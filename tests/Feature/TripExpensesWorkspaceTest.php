<?php

use App\Domains\Auth\WebSessionService;
use App\Domains\Consignment\Enums\LrStatus;
use App\Domains\Master\Catalogue\Enums\OwnerCatalogueType;
use App\Domains\OwnFleet\Driver\DriverAdvanceService;
use App\Domains\OwnFleet\Invoice\TripInvoiceService;
use App\Domains\OwnFleet\Trip\TripMovementService;
use App\Models\BankCashAccount;
use App\Models\CustomerWebSession;
use App\Models\OwnerCatalogueItem;
use App\Models\TripExpense;
use App\Support\Tenant\TenantContextHolder;
use Database\Seeders\RbacSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Support\Facades\Cache;

require_once __DIR__.'/../Support/OwnFleetTripHelpers.php';

beforeEach(function () {
    TenantContextHolder::clear();
    Cache::flush();
    (new RbacSeeder)->run();
    (new SubscriptionCatalogueSeeder)->run();
    $this->withoutMiddleware(PreventRequestForgery::class);
});

afterEach(function () {
    TenantContextHolder::clear();
});

function tripExpenseHttpAs(mixed $user, array $ctx): void
{
    test()->flushSession();
    CustomerWebSession::query()->where('user_id', $user->id)->delete();
    test()->actingAs($user);
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($ctx['company'], $ctx['branch']);
}

test('dedicated trip expenses workspace renders context diesel and profitability props', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $trip = tripCreatePendingTrip($ctx);

    $this->flushSession();
    $this->actingAs($ctx['member']);
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($ctx['company'], $ctx['branch']);

    $this->get(route('branch.trips.expenses', [$trip]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('branch/trips/expenses')
            ->where('trip.id', $trip->id)
            ->where('trip.lr_number', $trip->lorryReceipt?->lr_number)
            ->has('expenses')
            ->has('profit.diesel_expected_vs_actual_available')
            ->has('profit.total_revenue')
            ->has('formOptions.expense_categories')
            ->has('urls.add_expense')
            ->has('urls.remove_expense'));
});

test('expense store redirects to dedicated expenses workspace and persists diesel variance inputs', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $trip = tripCreatePendingTrip($ctx);

    $fuel = OwnerCatalogueItem::factory()->create([
        'owner_user_id' => $ctx['owner']->id,
        'catalogue_type' => OwnerCatalogueType::ExpenseCategory->value,
        'name' => 'Fuel',
        'code' => 'FUEL-WS',
        'is_active' => true,
    ]);

    $this->flushSession();
    $this->actingAs($ctx['member']);
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($ctx['company'], $ctx['branch']);

    $this->post(route('branch.trips.expenses.store', [$trip]), [
        'expense_category_id' => $fuel->id,
        'expense_date' => now('Asia/Kolkata')->toDateString(),
        'is_diesel' => true,
        'diesel_litres' => '40.000',
        'diesel_rate_per_litre' => '95.5000',
        'diesel_odometer' => '12000.0',
        'planned_diesel_quantity' => '38.000',
        'planned_diesel_rate' => '95.5000',
        'remarks' => 'Pump fill',
    ])->assertRedirect(route('branch.trips.expenses', [$trip]));

    $expense = TripExpense::query()
        ->where('trip_id', $trip->id)
        ->whereNull('deleted_at')
        ->firstOrFail();

    expect((bool) $expense->is_diesel)->toBeTrue()
        ->and((string) $expense->diesel_litres)->toStartWith('40')
        ->and((string) $expense->planned_diesel_quantity)->toStartWith('38');

    $this->flushSession();
    CustomerWebSession::query()->where('user_id', $ctx['member']->id)->delete();
    $this->actingAs($ctx['member']);
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($ctx['company'], $ctx['branch']);

    $this->get(route('branch.trips.expenses', [$trip]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('profit.diesel_expected_vs_actual_available', true)
            ->where('expenses.0.is_diesel', true));
});

test('bilty register manage expenses points at dedicated expenses route', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $trip = tripCreatePendingTrip($ctx);

    $this->flushSession();
    $this->actingAs($ctx['member']);
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($ctx['company'], $ctx['branch']);

    $expected = route('branch.trips.expenses', [$trip], absolute: false);

    $this->get(route('branch.lorry-receipts.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('lorryReceipts.data.0.primary_operation.kind', 'manage_expenses')
            ->where('lorryReceipts.data.0.primary_operation.expenses_url', $expected));
});

test('trip-level bilty planning fuel budget and driver advance reconcile in manage expenses', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $trip = tripCreatePendingTrip($ctx);

    $trip->forceFill([
        'planned_starting_odometer' => '1000.0',
        'expected_distance' => '400.0',
        'planned_diesel_liters' => '80.000',
        'diesel_rate_per_liter' => '95.00',
        'diesel_budget' => '7600.00',
        'planned_mileage_km_per_liter' => '5.00',
        'planned_driver_advance' => '5000.00',
    ])->save();

    $cash = BankCashAccount::factory()->create([
        'company_id' => $ctx['company']->id,
        'branch_id' => $ctx['branch']->id,
        'account_kind' => 'cash',
        'name' => 'Branch Petty Cash',
    ]);

    $advances = app(DriverAdvanceService::class);
    $advances->record($ctx['company'], $ctx['branch'], $ctx['member'], [
        'driver_party_id' => $ctx['primaryDriver']->id,
        'trip_id' => $trip->id,
        'entry_type' => 'advance',
        'amount' => '3500.00',
        'payment_mode' => 'cash',
        'bank_cash_account_id' => $cash->id,
    ]);
    $advances->record($ctx['company'], $ctx['branch'], $ctx['member'], [
        'driver_party_id' => $ctx['primaryDriver']->id,
        'trip_id' => $trip->id,
        'entry_type' => 'settlement',
        'amount' => '1200.00',
        'payment_mode' => 'adjustment',
    ]);

    $this->flushSession();
    $this->actingAs($ctx['member']);
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($ctx['company'], $ctx['branch']);

    $this->get(route('branch.trips.expenses', [$trip]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('profit.diesel_expected_vs_actual_available', true)
            ->where('profit.planned_diesel_litres', '80.000')
            ->where('profit.planned_diesel_amount', '7600.00')
            ->where('profit.planned_mileage_km_per_liter', '5.00')
            ->where('trip.driver_trip_balance.planned_advance', '5000.00')
            ->where('trip.driver_trip_balance.advances', '3500.00')
            ->where('trip.driver_trip_balance.settlements', '1200.00')
            ->where('trip.driver_trip_balance.net_balance', '2300.00'));
});

test('ownfleet bilty status lifecycle flows pending to in progress to delivered to invoiced from manage expenses and register', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    tripEnsureCompanyGstSnapshot($ctx['company']);
    $customer = tripCreateBillingCustomer($ctx);
    $trip = tripCreatePendingTrip($ctx);
    $lr = $trip->lorryReceipt()->firstOrFail();
    tripAssignBillingCustomer($lr, $customer, $ctx);

    $movements = app(TripMovementService::class);
    $p = $movements->addPickup($trip, $ctx['member'], [
        'station_id' => $ctx['fromStation']->id,
        'weight' => '100',
        'pickup_date' => now('Asia/Kolkata')->toDateString(),
    ]);
    $d = $movements->addDrop($trip, $ctx['member'], [
        'station_id' => $ctx['toStation']->id,
    ]);
    $movements->upsertAllocation($trip, $ctx['member'], [
        'trip_pickup_id' => $p->id,
        'trip_drop_id' => $d->id,
        'allocation_weight' => '100',
        'freight' => '15000',
    ]);

    tripExpenseHttpAs($ctx['member'], $ctx);

    // Cannot manually set OwnFleet LR directly to invoiced.
    $this->post(route('branch.lorry-receipts.change-status', [$lr]), [
        'status' => LrStatus::Invoiced->value,
    ])->assertSessionHasErrors('status');

    // Pending -> In Progress
    tripExpenseHttpAs($ctx['member'], $ctx);
    $this->post(route('branch.lorry-receipts.change-status', [$lr]), [
        'status' => LrStatus::InProgress->value,
        'starting_odometer' => '1000',
    ])->assertRedirect(route('branch.lorry-receipts.index'))->assertSessionHasNoErrors();

    expect($lr->fresh()?->status)->toBe(LrStatus::InProgress);

    // In Progress -> Delivered (completes Trip too)
    tripExpenseHttpAs($ctx['member'], $ctx);
    $this->post(route('branch.lorry-receipts.change-status', [$lr]), [
        'status' => LrStatus::Delivered->value,
        'ending_odometer' => '1350',
    ])->assertRedirect(route('branch.lorry-receipts.index'))->assertSessionHasNoErrors();

    expect($lr->fresh()?->status)->toBe(LrStatus::Delivered);

    // Manage Expenses + Bilty Register + Bilty Show now expose Create Invoice link.
    $expectedInvoiceCreate = route('branch.trip-invoices.create', ['lorry_receipt_id' => $lr->id], false);
    tripExpenseHttpAs($ctx['member'], $ctx);
    $this->get(route('branch.trips.expenses', [$trip]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('trip.can_create_invoice', true)
            ->where('urls.invoice_create', $expectedInvoiceCreate));

    tripExpenseHttpAs($ctx['member'], $ctx);
    $this->get(route('branch.lorry-receipts.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('lorryReceipts.data.0.primary_operation.invoice_create_url', $expectedInvoiceCreate));

    tripExpenseHttpAs($ctx['member'], $ctx);
    $this->get(route('branch.lorry-receipts.show', [$lr]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('primaryOperation.invoice_create_url', $expectedInvoiceCreate));

    // Creating Trip Invoice transitions LR to Invoiced and surfaces View Invoice.
    $invoice = app(TripInvoiceService::class)->createIndividual(
        $ctx['company'],
        $ctx['branch'],
        $ctx['member'],
        $lr->id,
        ['number_mode' => 'manual', 'manual_number' => 'INV-STAGE5-1'],
    );
    expect($lr->fresh()?->status)->toBe(LrStatus::Invoiced);

    $expectedInvoiceShow = route('branch.trip-invoices.show', [$invoice], false);
    tripExpenseHttpAs($ctx['member'], $ctx);
    $this->get(route('branch.trips.expenses', [$trip]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('trip.can_create_invoice', false)
            ->where('urls.invoice_show', $expectedInvoiceShow));

    tripExpenseHttpAs($ctx['member'], $ctx);
    $this->get(route('branch.lorry-receipts.show', [$lr]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('primaryOperation.invoice_show_url', $expectedInvoiceShow));
});

test('trip invoice consolidate preselects query lorry receipt ids and provides customer options', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $customer = tripCreateBillingCustomer($ctx);

    $trip1 = tripCreatePendingTrip($ctx);
    $lr1 = $trip1->lorryReceipt()->firstOrFail();
    tripAssignBillingCustomer($lr1, $customer, $ctx);
    tripCompleteTrip($ctx, $trip1->fresh());

    $trip2 = tripCreatePendingTrip($ctx);
    $lr2 = $trip2->lorryReceipt()->firstOrFail();
    tripAssignBillingCustomer($lr2, $customer, $ctx);
    tripCompleteTrip($ctx, $trip2->fresh());

    $this->flushSession();
    $this->actingAs($ctx['member']);
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($ctx['company'], $ctx['branch']);

    $this->get(route('branch.trip-invoices.consolidate', ['lorry_receipt_ids' => [$lr1->id, $lr2->id]]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('branch/trip-invoices/consolidate')
            ->where('preselectedLrIds', [$lr1->id, $lr2->id])
            ->has('customerOptions', 1)
            ->has('eligibleReceipts', 2));
});
