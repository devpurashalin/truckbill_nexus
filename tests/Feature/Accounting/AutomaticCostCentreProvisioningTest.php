<?php

use App\Domains\Accounting\AccountingActivationLifecycleService;
use App\Domains\Accounting\CostCentreProvisioningService;
use App\Domains\Accounting\Enums\CostCentreKind;
use App\Domains\Company\CompanyWorkspaceService;
use App\Domains\Master\Vehicle\VehicleService;
use App\Domains\OwnFleet\Enums\TripStatus;
use App\Models\AccountingPostingLink;
use App\Models\AccountingVoucherLine;
use App\Models\CostCentre;
use App\Models\LorryHire;
use App\Models\LorryReceipt;
use App\Models\Trip;
use App\Models\Vehicle;
use App\Support\Tenant\TenantContextHolder;
use Database\Seeders\RbacSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\TdsReferenceRulesSeeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

require_once __DIR__.'/../../Support/BrokerLorryHireHelpers.php';
require_once __DIR__.'/../../Support/OwnFleetTripHelpers.php';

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

test('activation seeds branch and own vehicle cost centres once and syncs renamed masters', function () {
    $ctx = tripWorkspace(['ownfleet'], ['accounting']);
    $centres = app(CostCentreProvisioningService::class);

    app(AccountingActivationLifecycleService::class)->ensureCutoverState($ctx['company'], $ctx['owner']);

    $branchCentre = CostCentre::query()
        ->where('company_id', $ctx['company']->id)
        ->where('source_type', $ctx['branch']::class)
        ->where('source_id', $ctx['branch']->id)
        ->first();
    $vehicleCentre = CostCentre::query()
        ->where('company_id', $ctx['company']->id)
        ->where('source_type', Vehicle::class)
        ->where('source_id', $ctx['vehicle']->id)
        ->first();

    expect($branchCentre)->not->toBeNull()
        ->and($branchCentre->kind)->toBe(CostCentreKind::Branch)
        ->and($branchCentre->name)->toBe($ctx['branch']->name)
        ->and($branchCentre->is_active)->toBeTrue()
        ->and($vehicleCentre)->not->toBeNull()
        ->and($vehicleCentre->kind)->toBe(CostCentreKind::Vehicle)
        ->and($vehicleCentre->name)->toBe($ctx['vehicle']->registration_number);

    $countAfterSeed = CostCentre::query()->where('company_id', $ctx['company']->id)->count();

    app(CompanyWorkspaceService::class)->updateBranch($ctx['branch'], 'Renamed Depot', 'Rename branch for cost centre sync');
    $updatedVehicle = app(VehicleService::class)->update($ctx['owner'], $ctx['vehicle']->fresh(), [
        'registration_number' => 'MH12AB1234',
    ], 'Sync vehicle registration');

    $centres->seedForCompany($ctx['company']->fresh());

    expect(CostCentre::query()->where('company_id', $ctx['company']->id)->count())->toBe($countAfterSeed)
        ->and($branchCentre->fresh()->name)->toBe('Renamed Depot')
        ->and($vehicleCentre->fresh()->name)->toBe($updatedVehicle->registration_number)
        ->and(CostCentre::query()->where('company_id', $ctx['company']->id)->where('source_type', $ctx['branch']::class)->count())->toBe(1)
        ->and(CostCentre::query()->where('company_id', $ctx['company']->id)->where('source_type', Vehicle::class)->count())->toBe(1);
});

test('multi point bilties on one trip share a single trip cost centre', function () {
    $ctx = tripWorkspace(['ownfleet'], ['accounting']);
    $centres = app(CostCentreProvisioningService::class);

    $first = LorryReceipt::factory()->forBranch($ctx['branch'])->ownFleet()->create([
        'lr_number' => 'LR-MP-001',
        'vehicle_id' => $ctx['vehicle']->id,
    ]);
    $second = LorryReceipt::factory()->forBranch($ctx['branch'])->ownFleet()->create([
        'lr_number' => 'LR-MP-002',
        'vehicle_id' => $ctx['vehicle']->id,
    ]);

    $fromReceipt = $centres->ensureForTrip($ctx['company'], $first);

    $trip = Trip::query()->create([
        'id' => (string) Str::uuid(),
        'company_id' => $ctx['company']->id,
        'branch_id' => $ctx['branch']->id,
        'lorry_receipt_id' => $first->id,
        'status' => TripStatus::Pending,
        'vehicle_id' => $ctx['vehicle']->id,
        'driver_party_id' => $ctx['primaryDriver']->id,
        'created_by_user_id' => $ctx['owner']->id,
    ]);
    $first->forceFill(['trip_id' => $trip->id, 'trip_sequence_no' => 1])->save();
    $second->forceFill(['trip_id' => $trip->id, 'trip_sequence_no' => 2])->save();

    $fromTrip = $centres->ensureForTrip($ctx['company'], $trip);
    $fromSecond = $centres->ensureForTrip($ctx['company'], $second->fresh());

    expect($fromTrip->id)->toBe($fromReceipt->id)
        ->and($fromSecond->id)->toBe($fromTrip->id)
        ->and($fromTrip->fresh()->kind)->toBe(CostCentreKind::Trip)
        ->and($fromTrip->fresh()->source_type)->toBe(Trip::class)
        ->and($fromTrip->fresh()->source_id)->toBe($trip->id)
        ->and(CostCentre::query()->where('company_id', $ctx['company']->id)->where('kind', CostCentreKind::Trip)->count())->toBe(1);
});

test('operational income and expense lines receive the most specific cost centre', function () {
    $ctx = brokerWorkspace(['accounting']);
    $hire = brokerCreateLorryHire($ctx);

    $link = AccountingPostingLink::query()
        ->where('company_id', $ctx['company']->id)
        ->where('source_type', LorryHire::class)
        ->where('source_id', $hire->id)
        ->where('posting_purpose', 'hire_recognized')
        ->first();

    expect($link)->not->toBeNull();

    $lines = AccountingVoucherLine::query()
        ->where('accounting_voucher_id', $link->accounting_voucher_id)
        ->get();
    $expenseLine = $lines->first(fn (AccountingVoucherLine $line): bool => $line->narration === 'Transporter freight');
    $payableLine = $lines->first(fn (AccountingVoucherLine $line): bool => $line->narration === 'Transporter payable');

    expect($expenseLine)->not->toBeNull()
        ->and($expenseLine->cost_centre_id)->not->toBeNull()
        ->and($payableLine)->not->toBeNull()
        ->and($payableLine->cost_centre_id)->toBeNull();

    $centre = CostCentre::query()->findOrFail($expenseLine->cost_centre_id);
    $receipt = $hire->lorryReceipt()->firstOrFail();

    expect($centre->kind)->toBe(CostCentreKind::Trip)
        ->and($centre->source_type)->toBe(LorryReceipt::class)
        ->and($centre->source_id)->toBe($receipt->id);
});
