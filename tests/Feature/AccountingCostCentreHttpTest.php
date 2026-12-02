<?php

use App\Domains\Accounting\AccountingActivationLifecycleService;
use App\Domains\Accounting\AccountingWorkspaceService;
use App\Domains\Accounting\Enums\AccountingVoucherType;
use App\Domains\Accounting\Enums\CostCentreKind;
use App\Domains\Accounting\SystemLedgerResolver;
use App\Domains\Accounting\VoucherPostingService;
use App\Models\CostCentre;
use App\Support\Tenant\TenantContext;
use App\Support\Tenant\TenantContextHolder;
use Database\Seeders\RbacSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\TdsReferenceRulesSeeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

require_once __DIR__.'/../Support/BrokerLorryHireHelpers.php';
require_once __DIR__.'/../Support/AccountingHttpHelpers.php';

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

test('cost centres can be created and allocated on posted vouchers', function () {
    $ctx = brokerWorkspace(['accounting']);
    app(AccountingWorkspaceService::class)->bootstrap($ctx['company']);
    app(AccountingActivationLifecycleService::class)->activateCutover(
        $ctx['company']->fresh(),
        $ctx['owner'],
        null,
        $ctx['branch'],
    );

    accountingActAs($ctx, $ctx['owner']);

    $this->get(route('branch.accounting.cost-centres.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('accounting/cost-centres/index'));

    accountingActAs($ctx, $ctx['owner']);
    $this->post(route('branch.accounting.cost-centres.store'), [
        'name' => 'North Zone',
        'code' => 'NZ',
        'kind' => CostCentreKind::Branch->value,
    ])->assertRedirect(route('branch.accounting.cost-centres.index'));

    $centre = CostCentre::query()
        ->where('company_id', $ctx['company']->id)
        ->where('name', 'North Zone')
        ->firstOrFail();

    TenantContextHolder::inject(new TenantContext(
        companyId: $ctx['company']->id,
        branchId: $ctx['branch']->id,
        ownerId: (string) $ctx['company']->owner_user_id,
        isInternal: false,
        isOwnerScope: true,
    ));

    $resolver = app(SystemLedgerResolver::class);
    $cash = $resolver->requireByName($ctx['company'], 'Cash');
    $expense = $resolver->requireByName($ctx['company'], 'Transporter Freight Expense');

    app(VoucherPostingService::class)->postManual(
        $ctx['company'],
        $ctx['owner'],
        [
            'voucher_type' => AccountingVoucherType::Payment,
            'voucher_date' => '2026-04-12',
            'narration' => 'Zone freight',
            'source_type' => 'manual',
            'source_id' => 'cc-'.(string) Str::uuid(),
            'posting_purpose' => 'manual',
        ],
        [
            [
                'gl_ledger_id' => $expense->id,
                'debit_amount' => '250.00',
                'credit_amount' => '0.00',
                'cost_centre_id' => $centre->id,
            ],
            [
                'gl_ledger_id' => $cash->id,
                'debit_amount' => '0.00',
                'credit_amount' => '250.00',
                'cost_centre_id' => $centre->id,
            ],
        ],
        $ctx['branch'],
    );

    accountingActAs($ctx, $ctx['owner']);
    $this->get(route('branch.accounting.cost-centres.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('accounting/cost-centres/index')
            ->has('summary', 1)
            ->where('summary.0.name', 'North Zone')
            ->where('summary.0.debit', '250.00'));
});
