<?php

use App\Domains\Auth\WebSessionService;
use App\Domains\Company\CompanyWorkspaceService;
use App\Domains\Company\Enums\DataVisibility;
use App\Domains\Consignment\Enums\FreightRateType;
use App\Domains\Consignment\Enums\LrWorkflowContext;
use App\Domains\Consignment\LorryReceiptService;
use App\Domains\Master\Party\Enums\PartyRoleType;
use App\Domains\Master\Party\Exceptions\PartyDomainException;
use App\Domains\Master\Party\PartyService;
use App\Domains\Master\Vehicle\VehicleOptionQuery;
use App\Domains\OwnFleet\Driver\VehicleDriverAssignmentService;
use App\Domains\OwnFleet\Trip\TripService;
use App\Domains\Rbac\Enums\PermissionDomain;
use App\Domains\Rbac\PermissionCodes;
use App\Domains\Rbac\RoleAssignmentService;
use App\Domains\Subscription\Enums\SubscriptionModule;
use App\Models\Branch;
use App\Models\Company;
use App\Models\CompanySubscription;
use App\Models\CustomerWebSession;
use App\Models\Party;
use App\Models\Permission;
use App\Models\Role;
use App\Models\RolePermission;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\VehicleDriverAssignment;
use App\Support\Audit\AuditAction;
use App\Support\Audit\AuditEntry;
use App\Support\Tenant\TenantContextHolder;
use Carbon\CarbonImmutable;
use Database\Seeders\RbacSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;

require_once __DIR__.'/../Support/OwnFleetTripHelpers.php';

beforeEach(function () {
    TenantContextHolder::clear();
    (new RbacSeeder)->run();
    (new SubscriptionCatalogueSeeder)->run();
});

afterEach(function () {
    TenantContextHolder::clear();
});

function boundaryHttpAs(User $user, Company $company, Branch $branch): void
{
    test()->flushSession();
    CustomerWebSession::query()->where('user_id', $user->id)->delete();
    test()->actingAs($user->fresh());
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($company, $branch);
}

function makeCustomerRoleWithPermissions(string $slug, string $name, array $permissionCodes): Role
{
    $role = Role::query()->create([
        'domain' => PermissionDomain::Customer->value,
        'name' => $name,
        'slug' => $slug,
        'is_system' => false,
    ]);

    foreach ($permissionCodes as $code) {
        $permission = Permission::query()->where('code', $code)->firstOrFail();
        RolePermission::query()->create([
            'role_id' => $role->id,
            'permission_id' => $permission->id,
            'deactivated_at' => null,
        ]);
    }

    Cache::flush();

    return $role;
}

function assignBranchRole(User $owner, Company $company, Branch $branch, User $user, Role $role): void
{
    $workspace = app(CompanyWorkspaceService::class);
    $rbac = app(RoleAssignmentService::class);

    $membership = $company->memberships()->where('user_id', $user->id)->first()
        ?? $workspace->addMembership($company, $user, 'Join workspace');
    $assignment = $membership->branchAssignments()->where('branch_id', $branch->id)->first()
        ?? $workspace->assignBranch($membership, $branch, 'Assign branch');

    $rbac->assignCustomerBranchRole($owner, $membership, $branch, $assignment, $role, 'Assign '.$role->slug);
}

test('soft deleting a driver closes future assignments cleanly without blocking new drivers or appearing scheduled/active', function () {
    $ctx = tripWorkspace([SubscriptionModule::OwnFleet->value]);
    $assignments = app(VehicleDriverAssignmentService::class);
    $parties = app(PartyService::class);
    $tz = filled($ctx['company']->timezone) ? (string) $ctx['company']->timezone : 'Asia/Kolkata';
    $today = CarbonImmutable::now($tz)->toDateString();

    $vehicleA = $ctx['vehicle'];
    $vehicleB = Vehicle::factory()->own()->create([
        'company_id' => $ctx['company']->id,
        'branch_id' => $ctx['branch']->id,
        'registration_number' => 'MH14DL'.random_int(1000, 9999),
        'is_active' => true,
    ]);
    $vehicleC = Vehicle::factory()->own()->create([
        'company_id' => $ctx['company']->id,
        'branch_id' => $ctx['branch']->id,
        'registration_number' => 'MH14DL'.random_int(1000, 9999),
        'is_active' => true,
    ]);

    $createDriver = function (string $name, string $license) use ($ctx, $parties): Party {
        return $parties->create($ctx['owner'], $ctx['company'], $ctx['branch'], [
            'name' => $name,
            'contact_number' => '98'.str_pad((string) random_int(10000000, 99999999), 8, '0', STR_PAD_LEFT),
        ], [[
            'role' => PartyRoleType::Driver->value,
            'attributes' => [
                'driver_type' => 'permanent',
                'license_number' => $license,
                'license_expiry' => CarbonImmutable::now()->addYear()->toDateString(),
                'joining_date' => '2024-01-01',
            ],
        ]], 'Create '.$name);
    };

    $futureDeletedDriver = $createDriver('Future Deleted Driver', 'MH12FUT0001');
    $activeDeletedDriver = $createDriver('Active Deleted Driver', 'MH12ACT0002');
    $replacementDriver = $createDriver('Replacement Driver', 'MH12REP0003');

    // 1. Historical closed assignment on vehicleC for activeDeletedDriver (must remain immutable).
    $histFrom = CarbonImmutable::now($tz)->subDays(30)->toDateString();
    $histTo = CarbonImmutable::now($tz)->subDays(15)->toDateString();
    $historicalAssignment = $assignments->assignPrimaryDriver(
        $ctx['owner'],
        $ctx['company'],
        $ctx['branch'],
        $vehicleC,
        $activeDeletedDriver->id,
        $histFrom,
        $histTo,
        'Historical tenure',
    );

    // 2. Active assignment on vehicleA + Trip linked to activeDeletedDriver.
    $activeFrom = CarbonImmutable::now($tz)->subDays(5)->toDateString();
    $activeAssignment = $assignments->assignPrimaryDriver(
        $ctx['owner'],
        $ctx['company'],
        $ctx['branch'],
        $vehicleA,
        $activeDeletedDriver->id,
        $activeFrom,
        null,
        'Active tenure',
    );
    $billingCustomer = tripCreateBillingCustomer($ctx);
    $lr = app(LorryReceiptService::class)->create($ctx['company'], $ctx['branch'], $ctx['owner'], [
        'workflow_context' => LrWorkflowContext::OwnFleet->value,
        'vehicle_id' => $vehicleA->id,
        'number_mode' => 'auto',
        'lr_date' => $today,
        'from_station_id' => $ctx['fromStation']->id,
        'to_station_id' => $ctx['toStation']->id,
        'billing_customer_party_id' => $billingCustomer->id,
        'goods' => [[
            'goods_type_id' => $ctx['goodsType']->id,
            'package_type_id' => $ctx['packageType']->id,
            'goods_description' => 'Machine parts',
            'package_count' => 1,
            'actual_weight' => 100,
            'charged_weight' => 100,
            'freight_rate_type' => FreightRateType::FixedAmount->value,
            'freight_rate' => 4000,
        ]],
    ]);
    $trip = app(TripService::class)->createFromLorryReceipt($lr, $ctx['owner'], ['vehicle_id' => $vehicleA->id]);

    // 3. Future assignment on vehicleB for futureDeletedDriver.
    $futureStart = CarbonImmutable::now($tz)->addDays(10)->toDateString();
    $futureMid = CarbonImmutable::now($tz)->addDays(15)->toDateString();
    $futureAssignment = $assignments->assignPrimaryDriver(
        $ctx['owner'],
        $ctx['company'],
        $ctx['branch'],
        $vehicleB,
        $futureDeletedDriver->id,
        $futureStart,
        null,
        'Scheduled future tenure',
    );

    expect($futureAssignment->statusOn($today))->toBe('scheduled');

    // Soft-delete both drivers.
    $parties->softDelete($ctx['owner'], $futureDeletedDriver, 'Left before start');
    $parties->softDelete($ctx['owner'], $activeDeletedDriver, 'Resigned');

    $futureFresh = $futureAssignment->fresh();
    $activeFresh = $activeAssignment->fresh();
    $historicalFresh = $historicalAssignment->fresh();

    // Future assignment is ended immediately today AND at future dates (never scheduled, never active).
    expect($futureFresh)->not->toBeNull()
        ->and($futureFresh->assigned_to?->toDateString())->toBe($futureStart)
        ->and($futureFresh->statusOn($today))->toBe('ended')
        ->and($futureFresh->statusOn($futureStart))->toBe('ended')
        ->and($futureFresh->statusOn($futureMid))->toBe('ended')
        ->and(VehicleDriverAssignment::query()->whereKey($futureFresh->id)->activePrimaryOn($futureStart)->exists())->toBeFalse()
        ->and(VehicleDriverAssignment::query()->whereKey($futureFresh->id)->activePrimaryOn($futureMid)->exists())->toBeFalse()
        ->and(VehicleDriverAssignment::query()->whereKey($futureFresh->id)->overlappingPrimaryPeriod($futureStart, $futureMid)->exists())->toBeFalse();

    // Active assignment closed to today; vehicle primary driver cleared; historical Trip driver preserved; historical assignment untouched.
    expect($activeFresh->assigned_to?->toDateString())->toBe($today)
        ->and($activeFresh->statusOn($today))->toBe('ended')
        ->and($historicalFresh->assigned_from->toDateString())->toBe($histFrom)
        ->and($historicalFresh->assigned_to?->toDateString())->toBe($histTo)
        ->and($vehicleA->fresh()->primary_driver_party_id)->toBeNull()
        ->and($trip->fresh()->driver_party_id)->toBe($activeDeletedDriver->id);

    // Audit entries exist for closed assignments.
    expect(AuditEntry::query()
        ->where('subject_type', VehicleDriverAssignment::class)
        ->where('subject_id', $futureFresh->id)
        ->where('action', AuditAction::Updated->value)
        ->exists())->toBeTrue()
        ->and(AuditEntry::query()
            ->where('subject_type', VehicleDriverAssignment::class)
            ->where('subject_id', $activeFresh->id)
            ->where('action', AuditAction::Updated->value)
            ->exists())->toBeTrue();

    // Vehicle register & operational vehicle options must NOT show scheduled or active deleted driver.
    $rows = collect($assignments->registerRows($ctx['company'], $ctx['branch'], asOfDate: $today))->keyBy('vehicle_id');
    expect($rows[$vehicleB->id]['assignment_status'])->toBe('unassigned')
        ->and($rows[$vehicleB->id]['scheduled_driver_name'])->toBeNull()
        ->and($rows[$vehicleA->id]['assignment_status'])->toBe('unassigned')
        ->and($rows[$vehicleA->id]['driver_party_id'])->toBeNull();

    $vehicleOptions = collect(app(VehicleOptionQuery::class)->forBranch($ctx['company'], $ctx['branch']))->keyBy('id');
    expect($vehicleOptions[$vehicleA->id]['primary_driver_party_id'])->toBeNull()
        ->and($vehicleOptions[$vehicleB->id]['primary_driver_party_id'])->toBeNull();

    // Replacement driver CAN be assigned over the exact future period on vehicleB without conflict.
    $replacement = $assignments->assignPrimaryDriver(
        $ctx['owner'],
        $ctx['company'],
        $ctx['branch'],
        $vehicleB,
        $replacementDriver->id,
        $futureStart,
        null,
        'Take over scheduled slot',
    );

    expect($replacement->statusOn($today))->toBe('scheduled')
        ->and($replacement->statusOn($futureStart))->toBe('active');
});

test('party permissions strictly separate create edit delete visibility tenant and subscription boundaries', function () {
    $workspace = app(CompanyWorkspaceService::class);
    $parties = app(PartyService::class);

    $owner = User::factory()->customer()->create(['password' => Hash::make('secret')]);
    $company = $workspace->createCompany($owner, 'Boundary Co');
    $branchA = $company->branches()->firstOrFail();
    $branchB = $workspace->createBranch($company, 'Branch B', 'Add Branch B', ['city' => 'Mumbai', 'state' => 'Maharashtra']);

    $otherOwner = User::factory()->customer()->create();
    $otherCompany = $workspace->createCompany($otherOwner, 'Foreign Co');
    $otherBranch = $otherCompany->branches()->firstOrFail();

    $createOnlyRole = makeCustomerRoleWithPermissions('test.create_only', 'Create Only', [
        PermissionCodes::PLATFORM_VIEW,
        PermissionCodes::PLATFORM_CREATE,
    ]);
    $editOnlyRole = makeCustomerRoleWithPermissions('test.edit_only', 'Edit Only', [
        PermissionCodes::PLATFORM_VIEW,
        PermissionCodes::PLATFORM_EDIT,
    ]);
    $adminRole = Role::query()->where('domain', PermissionDomain::Customer->value)->where('slug', 'customer.admin')->firstOrFail();
    $viewerRole = Role::query()->where('domain', PermissionDomain::Customer->value)->where('slug', 'customer.viewer')->firstOrFail();

    $createOnlyUser = User::factory()->customer()->create(['password' => Hash::make('secret')]);
    $editOnlyUser = User::factory()->customer()->create(['password' => Hash::make('secret')]);
    $viewerUser = User::factory()->customer()->create(['password' => Hash::make('secret')]);
    $branchAAdmin = User::factory()->customer()->create(['password' => Hash::make('secret')]);
    $mixedBranchUser = User::factory()->customer()->create(['password' => Hash::make('secret')]);
    $inactiveMember = User::factory()->customer()->create(['password' => Hash::make('secret')]);

    assignBranchRole($owner, $company, $branchA, $createOnlyUser, $createOnlyRole);
    assignBranchRole($owner, $company, $branchA, $editOnlyUser, $editOnlyRole);
    assignBranchRole($owner, $company, $branchA, $viewerUser, $viewerRole);
    assignBranchRole($owner, $company, $branchA, $branchAAdmin, $adminRole);
    assignBranchRole($owner, $company, $branchA, $mixedBranchUser, $viewerRole);
    assignBranchRole($owner, $company, $branchB, $mixedBranchUser, $adminRole);

    assignBranchRole($owner, $company, $branchA, $inactiveMember, $adminRole);
    $company->memberships()->where('user_id', $inactiveMember->id)->update(['deactivated_at' => now()]);

    $sharedParty = $parties->create($owner, $company, null, [
        'name' => 'Shared Co Party',
        'contact_number' => '9811111111',
        'state' => 'Maharashtra',
        'city' => 'Pune',
    ], [['role' => PartyRoleType::Customer->value]], 'Create shared');

    $branchAParty = $parties->create($owner, $company, $branchA, [
        'name' => 'Branch A Restricted',
        'contact_number' => '9822222222',
        'state' => 'Maharashtra',
        'city' => 'Pune',
    ], [['role' => PartyRoleType::Customer->value]], 'Create branch A');

    $foreignParty = $parties->create($otherOwner, $otherCompany, $otherBranch, [
        'name' => 'Foreign Party',
        'contact_number' => '9833333333',
        'state' => 'Gujarat',
        'city' => 'Surat',
    ], [['role' => PartyRoleType::Customer->value]], 'Create foreign');

    // 1. Create-only user: CAN create, CANNOT edit or delete (service + HTTP).
    $createdByOp = $parties->create($createOnlyUser, $company, $branchA, [
        'name' => 'Operator Created',
        'contact_number' => '9844444444',
        'state' => 'Maharashtra',
        'city' => 'Pune',
    ], [['role' => PartyRoleType::Customer->value]], 'Op create');
    expect($createdByOp->name)->toBe('Operator Created');

    expect(fn () => $parties->update($createOnlyUser, $createdByOp, ['name' => 'Nope'], 'Edit deny', null, $branchA))
        ->toThrow(PartyDomainException::class);
    expect(fn () => $parties->softDelete($createOnlyUser, $createdByOp, 'Delete deny', $branchA))
        ->toThrow(PartyDomainException::class);

    boundaryHttpAs($createOnlyUser, $company, $branchA);
    $this->patchJson(route('branch.parties.update', [$createdByOp]), [
        'name' => 'Denied Edit',
        'remark' => 'Blocked',
    ])->assertForbidden();

    // 2. Edit-only user: CANNOT create (service + HTTP), CAN edit, CANNOT delete.
    expect(fn () => $parties->create($editOnlyUser, $company, $branchA, [
        'name' => 'Edit Only Create Deny',
        'contact_number' => '9855555555',
    ], [['role' => PartyRoleType::Customer->value]], 'Deny create'))
        ->toThrow(PartyDomainException::class);

    boundaryHttpAs($editOnlyUser, $company, $branchA);
    $this->postJson(route('branch.parties.store'), [
        'name' => 'Edit Only HTTP Create Deny',
        'roles' => [['role' => PartyRoleType::Customer->value]],
    ])->assertForbidden();

    $updatedByEdit = $parties->update($editOnlyUser, $createdByOp, ['name' => 'Edited By EditOnly'], 'Allow edit', null, $branchA);
    expect($updatedByEdit->name)->toBe('Edited By EditOnly');
    expect(fn () => $parties->softDelete($editOnlyUser, $createdByOp, 'Deny delete', $branchA))
        ->toThrow(PartyDomainException::class);

    // 3. Viewer: CAN view/search, CANNOT create/edit/delete.
    expect($parties->search($viewerUser, $company, $branchA)->total())->toBeGreaterThanOrEqual(2);
    expect(fn () => $parties->create($viewerUser, $company, $branchA, ['name' => 'V'], [['role' => PartyRoleType::Customer->value]]))
        ->toThrow(PartyDomainException::class);
    expect(fn () => $parties->update($viewerUser, $branchAParty, ['name' => 'V'], 'Deny', null, $branchA))
        ->toThrow(PartyDomainException::class);
    expect(fn () => $parties->softDelete($viewerUser, $branchAParty, 'Deny', $branchA))
        ->toThrow(PartyDomainException::class);

    // 4. Branch Admin on Branch A: CAN create and edit Branch A & shared party.
    $adminUpdated = $parties->update($branchAAdmin, $branchAParty, ['name' => 'Admin Updated A'], 'Admin edit', null, $branchA);
    expect($adminUpdated->name)->toBe('Admin Updated A');

    // 5. Company-wide shared party vs Branch-restricted party with mixed-role user (Viewer on A, Admin on B).
    boundaryHttpAs($mixedBranchUser, $company, $branchA);
    $this->patchJson(route('branch.parties.update', [$sharedParty]), [
        'name' => 'Shared Via Viewer Branch Denied',
        'remark' => 'Blocked on branch A',
    ])->assertForbidden();

    boundaryHttpAs($mixedBranchUser, $company, $branchB);
    $this->patchJson(route('branch.parties.update', [$sharedParty]), [
        'name' => 'Shared Via Admin Branch Allowed',
        'remark' => 'Allowed on branch B',
    ])->assertOk();
    expect($sharedParty->fresh()->name)->toBe('Shared Via Admin Branch Allowed');

    // 6. Branch-restricted party on Branch A is hidden/blocked from Branch B and Branch B admin.
    boundaryHttpAs($mixedBranchUser, $company, $branchB);
    $this->patchJson(route('branch.parties.update', [$branchAParty]), [
        'name' => 'Cross Branch Denied',
        'remark' => 'Blocked',
    ])->assertNotFound();

    expect(fn () => $parties->update($mixedBranchUser, $branchAParty, ['name' => 'Cross'], 'Blocked'))
        ->toThrow(PartyDomainException::class);

    // 7. Cross-company party reference: 404 on HTTP, PartyDomainException on service.
    boundaryHttpAs($owner, $company, $branchA);
    $this->patchJson(route('branch.parties.update', [$foreignParty]), [
        'name' => 'Cross Company Denied',
        'remark' => 'Blocked',
    ])->assertNotFound();

    expect(fn () => $parties->update($owner, $foreignParty, ['name' => 'Cross Co'], 'Blocked'))
        ->toThrow(PartyDomainException::class);

    // 8. Inactive membership denied on all operations.
    expect(fn () => $parties->search($inactiveMember, $company, $branchA))
        ->toThrow(PartyDomainException::class);
    expect(fn () => $parties->update($inactiveMember, $branchAParty, ['name' => 'Inactive'], 'Blocked'))
        ->toThrow(PartyDomainException::class);

    // 9. Branch-restricted Driver soft-delete cleanup never touches another branch/company vehicle assignment.
    $branchDriver = $parties->create($owner, $company, $branchA, [
        'name' => 'Branch A Driver',
        'contact_number' => '9866666666',
    ], [[
        'role' => PartyRoleType::Driver->value,
        'attributes' => [
            'driver_type' => 'permanent',
            'license_number' => 'MH12BRN0001',
            'joining_date' => '2024-01-01',
        ],
    ]], 'Driver branch A');
    $foreignDriver = $parties->create($otherOwner, $otherCompany, $otherBranch, [
        'name' => 'Foreign Company Driver',
        'contact_number' => '9866666600',
    ], [[
        'role' => PartyRoleType::Driver->value,
        'attributes' => [
            'driver_type' => 'permanent',
            'license_number' => 'GJ05FRN0001',
            'joining_date' => '2024-01-01',
        ],
    ]], 'Foreign driver');
    $foreignVehicle = Vehicle::factory()->own()->create([
        'company_id' => $otherCompany->id,
        'branch_id' => $otherBranch->id,
        'registration_number' => 'GJ05FR'.random_int(1000, 9999),
        'primary_driver_party_id' => $foreignDriver->id,
    ]);
    $branchBVehicle = Vehicle::factory()->own()->create([
        'company_id' => $company->id,
        'branch_id' => $branchB->id,
        'registration_number' => 'MH01BR'.random_int(1000, 9999),
        'primary_driver_party_id' => $branchDriver->id,
    ]);
    $parties->softDelete($owner, $branchDriver, 'Retire branch A driver', $branchA);
    expect($foreignVehicle->fresh()->primary_driver_party_id)->toBe($foreignDriver->id)
        ->and($branchBVehicle->fresh()->primary_driver_party_id)->toBe($branchDriver->id);

    // 10. Deactivated Branch blocks mutations even for Owner.
    $branchA->forceFill(['deactivated_at' => now()])->save();
    expect(fn () => $parties->update($owner, $branchAParty, ['name' => 'Deact Branch'], 'Blocked'))
        ->toThrow(PartyDomainException::class);
    $branchA->forceFill(['deactivated_at' => null])->save();

    // 11. Subscription write restrictions (PaidGrace blocks both HTTP & PartyService).
    tripActivatePaidModules($owner, $company, [SubscriptionModule::Broker->value]);
    CompanySubscription::query()->where('company_id', $company->id)->update([
        'paid_through_date' => now()->subDays(2)->toDateString(),
        'grace_ends_on' => now()->addDays(5)->toDateString(),
    ]);
    Cache::flush();

    expect(fn () => $parties->create($owner, $company, $branchA, ['name' => 'Grace Blocked'], [['role' => PartyRoleType::Customer->value]]))
        ->toThrow(PartyDomainException::class);
    expect(fn () => $parties->update($owner, $sharedParty, ['name' => 'Grace Edit Blocked'], 'Blocked', null, $branchA))
        ->toThrow(PartyDomainException::class);

    boundaryHttpAs($owner, $company, $branchA);
    $this->get(route('branch.parties.create'))->assertForbidden();
    boundaryHttpAs($owner, $company, $branchA);
    $this->get(route('branch.parties.edit', [$sharedParty]))->assertForbidden();
    boundaryHttpAs($owner, $company, $branchA);
    $this->postJson(route('branch.parties.store'), [
        'name' => 'Grace HTTP Blocked',
        'roles' => [['role' => PartyRoleType::Customer->value]],
    ])->assertForbidden();

    // 12. Deactivated Company blocks mutations even for Owner.
    CompanySubscription::query()->where('company_id', $company->id)->update([
        'paid_through_date' => now()->addMonth()->toDateString(),
        'grace_ends_on' => now()->addMonth()->addDays(10)->toDateString(),
    ]);
    $company->forceFill(['deactivated_at' => now()])->save();
    Cache::flush();

    expect(fn () => $parties->create($owner, $company, $branchA, ['name' => 'Deact Co'], [['role' => PartyRoleType::Customer->value]]))
        ->toThrow(PartyDomainException::class);
    expect(fn () => $parties->softDelete($owner, $sharedParty, 'Deact Co Delete'))
        ->toThrow(PartyDomainException::class);
});

test('company data visibility branch restriction blocks cross-branch edit at party master', function () {
    $workspace = app(CompanyWorkspaceService::class);
    $parties = app(PartyService::class);
    $owner = User::factory()->customer()->create();
    $company = $workspace->createCompany($owner, 'Restricted Co');
    $company->forceFill(['data_visibility' => DataVisibility::BranchWiseRestricted->value])->save();
    $branchA = $company->branches()->firstOrFail();
    $branchB = $workspace->createBranch($company, 'Branch B', 'Add Branch B', ['city' => 'Pune', 'state' => 'Maharashtra']);

    $partyA = $parties->create($owner, $company, $branchA, [
        'name' => 'Branch A Only',
        'contact_number' => '9877777777',
        'state' => 'Maharashtra',
        'city' => 'Pune',
    ], [['role' => PartyRoleType::Customer->value]], 'Create A');

    expect(fn () => $parties->update($owner, $partyA, ['name' => 'Via B'], 'Cross branch', null, $branchB))
        ->toThrow(PartyDomainException::class);
});
