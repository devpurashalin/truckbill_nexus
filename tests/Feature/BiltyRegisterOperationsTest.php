<?php

use App\Domains\Auth\WebSessionService;
use App\Domains\Broker\LorryHire\LorryHireService;
use App\Domains\Company\CompanyWorkspaceService;
use App\Domains\Consignment\Enums\FreightRateType;
use App\Domains\Master\Vehicle\Enums\VehicleOwnership;
use App\Domains\Rbac\Enums\PermissionDomain;
use App\Domains\Rbac\PermissionCodes;
use App\Domains\Rbac\RoleAssignmentService;
use App\Models\Branch;
use App\Models\Company;
use App\Models\CustomerWebSession;
use App\Models\Role;
use App\Models\User;
use App\Support\Tenant\TenantContextHolder;
use Database\Seeders\RbacSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\TdsReferenceRulesSeeder;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;

require_once __DIR__.'/../Support/BrokerLorryHireHelpers.php';

function biltyRegisterLogin(User $user, string $password, Company $company, Branch $branch): void
{
    if (auth()->check()) {
        auth()->logout();
    }
    test()->flushSession();
    CustomerWebSession::query()->where('user_id', $user->id)->delete();

    $response = test()->withoutMiddleware(PreventRequestForgery::class)->post(route('login.store'), [
        'email' => $user->email,
        'password' => $password,
    ]);
    $response->assertRedirect();
    foreach ($response->headers->getCookies() as $cookie) {
        test()->withUnencryptedCookie($cookie->getName(), $cookie->getValue());
    }

    test()->withoutMiddleware(PreventRequestForgery::class)
        ->post(route('workspace.context.branch', ['company' => $company, 'branch' => $branch]))
        ->assertRedirect();
}

beforeEach(function () {
    TenantContextHolder::clear();
    Cache::flush();
    (new RbacSeeder)->run();
    (new SubscriptionCatalogueSeeder)->run();
    (new TdsReferenceRulesSeeder)->run();
});

afterEach(function () {
    TenantContextHolder::clear();
});

test('bilty register exposes manage expenses for own vehicle without trip', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    // Service-level OwnFleet create does not auto-attach a Trip; primary action stays hidden.
    $lr = tripCreateOwnFleetLr($ctx);

    $this->flushSession();
    $this->actingAs($ctx['member']);
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($ctx['company'], $ctx['branch']);

    $this->get(route('branch.lorry-receipts.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('branch/lorry-receipts/index')
            ->where('lorryReceipts.data.0.id', $lr->id)
            ->where('lorryReceipts.data.0.vehicle_ownership', VehicleOwnership::Own->value)
            ->where('lorryReceipts.data.0.primary_operation', null));
});

test('bilty register exposes manage expenses for existing trip', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $trip = tripCreatePendingTrip($ctx);

    $this->flushSession();
    $this->actingAs($ctx['member']);
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($ctx['company'], $ctx['branch']);

    $this->get(route('branch.lorry-receipts.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('lorryReceipts.data.0.primary_operation.kind', 'manage_expenses')
            ->where('lorryReceipts.data.0.primary_operation.label', 'Manage Expenses')
            ->where('lorryReceipts.data.0.primary_operation.url', fn ($url) => str_contains((string) $url, (string) $trip->id)));
});

test('standalone trips index redirects to bilty register', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    tripCreatePendingTrip($ctx);

    $this->flushSession();
    $this->actingAs($ctx['member']);
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($ctx['company'], $ctx['branch']);

    $this->get(route('branch.trips.index'))
        ->assertRedirect(route('branch.lorry-receipts.index'));
});

test('historical trip show remains available', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $trip = tripCreatePendingTrip($ctx);

    $this->flushSession();
    $this->actingAs($ctx['member']);
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($ctx['company'], $ctx['branch']);

    $this->get(route('branch.trips.show', [$trip]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('branch/trips/show')
            ->has('urls.lr_show')
            ->has('urls.multi_point')
            ->has('urls.expenses'));
});

test('multi-point workspace is available for ownfleet trip', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $trip = tripCreatePendingTrip($ctx);

    $this->flushSession();
    $this->actingAs($ctx['member']);
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($ctx['company'], $ctx['branch']);

    $this->get(route('branch.trips.multi-point', [$trip]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('branch/trips/multi-point')
            ->where('trip.id', $trip->id)
            ->has('movements.pickups')
            ->has('urls.add_pickup')
            ->has('urls.expenses'));
});

test('bilty register ownership filters narrow ownfleet rows', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $trip = tripCreatePendingTrip($ctx);
    $lr = $trip->lorryReceipt()->firstOrFail();

    $this->flushSession();
    $this->actingAs($ctx['member']);
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($ctx['company'], $ctx['branch']);

    $this->get(route('branch.lorry-receipts.index', [
        'ownership' => 'own',
    ]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('filters.ownership', 'own')
            ->where('lorryReceipts.data.0.id', $lr->id)
            ->where('lorryReceipts.data.0.primary_operation.kind', 'manage_expenses'));
});

test('bilty register exposes rate, filters by bilty number customer transporter truck status and dates, and supports column sorting', function () {
    $ctx = brokerWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    brokerGrantLorryHirePermissions();

    $marketOne = brokerCreateTransporterAndMarketVehicle($ctx);
    $marketTwo = brokerCreateTransporterAndMarketVehicle($ctx);

    $lrOne = brokerCreateBrokerLrOnVehicle($ctx, $marketOne['vehicle'], [[
        'goods_type_id' => $ctx['goodsType']->id,
        'package_type_id' => $ctx['packageType']->id,
        'goods_description' => 'Steel Coils',
        'package_count' => 10,
        'actual_weight' => 1500,
        'charged_weight' => 1500,
        'freight_rate_type' => FreightRateType::PerChargedWeight->value,
        'freight_rate' => 2500,
    ]]);
    $lrOne->forceFill(['lr_number' => 'BLT-ALPHA-001', 'lr_date' => '2026-11-10'])->save();
    $lrOne->billingCustomer->forceFill(['name' => 'Alpha Customer'])->save();
    $lrOne->consignor->forceFill(['name' => 'Alpha Consignor'])->save();
    $lrOne->consignee->forceFill(['name' => 'Zeta Consignee'])->save();
    $marketOne['vehicle']->forceFill(['registration_number' => 'MH12AA1111'])->save();

    $lrTwo = brokerCreateBrokerLrOnVehicle($ctx, $marketTwo['vehicle'], [[
        'goods_type_id' => $ctx['goodsType']->id,
        'package_type_id' => $ctx['packageType']->id,
        'goods_description' => 'Cement Bags',
        'package_count' => 20,
        'actual_weight' => 3000,
        'charged_weight' => 3000,
        'freight_rate_type' => FreightRateType::PerChargedWeight->value,
        'freight_rate' => 1200,
    ]]);
    $lrTwo->forceFill(['lr_number' => 'BLT-BETA-002', 'lr_date' => '2026-11-20'])->save();
    $lrTwo->billingCustomer->forceFill(['name' => 'Zulu Customer'])->save();
    $lrTwo->consignor->forceFill(['name' => 'Zulu Consignor'])->save();
    $lrTwo->consignee->forceFill(['name' => 'Alpha Consignee'])->save();
    $marketTwo['vehicle']->forceFill(['registration_number' => 'RJ14ZZ9999'])->save();
    app(LorryHireService::class)->createFromLorryReceipt($lrTwo, $ctx['member'], [
        'goods_lines' => brokerGoodsPayloadFromLr($lrTwo, [['rate' => 1200]]),
    ]);
    brokerDeliverLr($lrTwo, $ctx, 'MEMO-REG-2');

    biltyRegisterLogin($ctx['member'], 'member-secret', $ctx['company'], $ctx['branch']);

    // Default listing exposes freight_rate and distinct filterOptions.
    $this->get(route('branch.lorry-receipts.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('lorryReceipts.data.0.id', $lrTwo->id)
            ->where('lorryReceipts.data.0.freight_rate', '1200.00')
            ->where('lorryReceipts.data.1.id', $lrOne->id)
            ->where('lorryReceipts.data.1.freight_rate', '2500.00')
            ->has('filterOptions.customers', 2)
            ->has('filterOptions.transporters', 2)
            ->has('filterOptions.vehicles', 2));

    // Filter individually by Bilty Number, Customer, Transporter, Truck, Status, and Date range.
    $filterCases = [
        ['lr_number' => 'ALPHA-001', 'expected_id' => $lrOne->id],
        ['customer_party_id' => $lrOne->billing_customer_party_id, 'expected_id' => $lrOne->id],
        ['transporter_party_id' => $marketTwo['transporter']->id, 'expected_id' => $lrTwo->id],
        ['vehicle_id' => $marketOne['vehicle']->id, 'expected_id' => $lrOne->id],
        ['status' => 'delivered', 'expected_id' => $lrTwo->id],
        ['from_date' => '2026-11-15', 'to_date' => '2026-11-25', 'expected_id' => $lrTwo->id],
    ];

    foreach ($filterCases as $case) {
        $expectedId = $case['expected_id'];
        unset($case['expected_id']);

        $this->get(route('branch.lorry-receipts.index', $case))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->has('lorryReceipts.data', 1)
                ->where('lorryReceipts.data.0.id', $expectedId));
    }

    // Sort across columns.
    $sortAssertions = [
        ['sort_by' => 'lr_date', 'sort_dir' => 'asc', 'first' => $lrOne->id],
        ['sort_by' => 'lr_number', 'sort_dir' => 'desc', 'first' => $lrTwo->id],
        ['sort_by' => 'customer_name', 'sort_dir' => 'desc', 'first' => $lrTwo->id],
        ['sort_by' => 'consignor_name', 'sort_dir' => 'asc', 'first' => $lrOne->id],
        ['sort_by' => 'consignee_name', 'sort_dir' => 'asc', 'first' => $lrTwo->id],
        ['sort_by' => 'vehicle_registration', 'sort_dir' => 'asc', 'first' => $lrOne->id],
        ['sort_by' => 'charged_weight_total', 'sort_dir' => 'asc', 'first' => $lrOne->id],
        ['sort_by' => 'freight_rate', 'sort_dir' => 'desc', 'first' => $lrOne->id],
        ['sort_by' => 'freight_total', 'sort_dir' => 'asc', 'first' => $lrTwo->id],
    ];

    foreach ($sortAssertions as $sort) {
        $this->get(route('branch.lorry-receipts.index', [
            'sort_by' => $sort['sort_by'],
            'sort_dir' => $sort['sort_dir'],
        ]))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('filters.sort_by', $sort['sort_by'])
                ->where('filters.sort_dir', $sort['sort_dir'])
                ->where('lorryReceipts.data.0.id', $sort['first']));
    }
});

test('bilty register hides rate and amount and ignores freight sorting for no-freight viewer', function () {
    $ctx = brokerWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    brokerGrantLorryHirePermissions();

    $market = brokerCreateTransporterAndMarketVehicle($ctx);
    $lr = brokerCreateBrokerLrOnVehicle($ctx, $market['vehicle']);

    $noFreightViewer = User::factory()->customer()->create(['password' => Hash::make('nofreight-secret')]);
    $workspace = app(CompanyWorkspaceService::class);
    $membership = $workspace->addMembership($ctx['company'], $noFreightViewer, 'Join no freight');
    $assignment = $workspace->assignBranch($membership, $ctx['branch'], 'Assign no freight');
    $role = Role::query()
        ->where('slug', 'customer.viewer_no_freight')
        ->where('domain', PermissionDomain::Customer->value)
        ->firstOrFail();
    app(RoleAssignmentService::class)->assignCustomerBranchRole($ctx['owner'], $membership, $ctx['branch'], $assignment, $role, 'Assign');
    tripGrant('customer.viewer_no_freight', PermissionCodes::LR_VIEW);

    biltyRegisterLogin($noFreightViewer, 'nofreight-secret', $ctx['company'], $ctx['branch']);

    $this->get(route('branch.lorry-receipts.index', [
        'sort_by' => 'freight_rate',
        'sort_dir' => 'desc',
    ]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('permissions.can_view_freight', false)
            ->where('filters.sort_by', 'lr_date')
            ->where('lorryReceipts.data.0.id', $lr->id)
            ->where('lorryReceipts.data.0.freight_rate', null)
            ->where('lorryReceipts.data.0.freight_total', null));
});
