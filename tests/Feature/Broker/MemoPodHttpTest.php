<?php

use App\Domains\Auth\WebSessionService;
use App\Domains\Broker\Enums\BrokerDeliveryStatus;
use App\Domains\Broker\Invoice\BrokerInvoiceService;
use App\Domains\Consignment\Enums\LrStatus;
use App\Domains\Document\DocumentParentTypes;
use App\Domains\Rbac\PermissionCodes;
use App\Models\BrokerDelivery;
use App\Models\CustomerWebSession;
use App\Models\DocumentAttachment;
use App\Support\Files\Scanning\MalwareScanner;
use App\Support\Files\Scanning\PassThroughMalwareScanner;
use App\Support\Tenant\TenantContextHolder;
use Database\Seeders\RbacSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\TdsReferenceRulesSeeder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;

require_once __DIR__.'/../../Support/BrokerLorryHireHelpers.php';
require_once __DIR__.'/../../Support/OwnFleetTripHelpers.php';
require_once __DIR__.'/../../Support/RbacPersonaHelpers.php';

beforeEach(function () {
    TenantContextHolder::clear();
    Cache::flush();
    (new RbacSeeder)->run();
    (new SubscriptionCatalogueSeeder)->run();
    (new TdsReferenceRulesSeeder)->run();
    Storage::fake('private_files');
    config(['files.disk' => 'private_files', 'files.scanner' => 'pass', 'files.max_bytes' => 2 * 1024 * 1024]);
    app()->bind(MalwareScanner::class, fn () => new PassThroughMalwareScanner);
    brokerGrantLorryHirePermissions();
    brokerGrantDeliveryAdjustmentPermissions();
    $this->withoutMiddleware(PreventRequestForgery::class);
});

afterEach(function () {
    TenantContextHolder::clear();
});

function actAsMemoOperator(array $ctx): void
{
    test()->flushSession();
    CustomerWebSession::query()->where('user_id', $ctx['member']->id)->delete();
    test()->actingAs($ctx['member']);
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($ctx['company'], $ctx['branch']);
}

test('memo context lists the selected bilties for one customer', function () {
    $ctx = brokerWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $hire = brokerCreateLorryHire($ctx);
    $customer = brokerSetBillingCustomer($hire->lorryReceipt, $ctx);
    actAsMemoOperator($ctx);

    $this->getJson(route('branch.broker.deliveries.memo-context', ['lorry_receipt_ids' => [$hire->lorry_receipt_id]]))
        ->assertOk()
        ->assertJsonPath('customer_name', $customer->name)
        ->assertJsonPath('receipts.0.id', $hire->lorry_receipt_id);
});

test('memo / pod from the register assigns the memo, marks delivered, attaches the optional pod and returns to the register', function () {
    $ctx = brokerWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $hire = brokerCreateLorryHire($ctx);
    brokerSetBillingCustomer($hire->lorryReceipt, $ctx);
    actAsMemoOperator($ctx);
    $register = route('branch.broker.lorry-hires.index', ['pending_memo' => 1]);
    $memoDate = now()->toDateString();

    $this->from($register)
        ->post(route('branch.broker.deliveries.memo'), [
            'lorry_receipt_ids' => [$hire->lorry_receipt_id],
            'memo_number' => 'MEMO-HTTP-1',
            'memo_date' => $memoDate,
            'pod_document' => UploadedFile::fake()->create('pod.pdf', 100, 'application/pdf'),
        ])
        ->assertRedirect($register)
        ->assertSessionHas('success', 'Memo / POD MEMO-HTTP-1 assigned to 1 Bilty; marked delivered.');

    $delivery = BrokerDelivery::query()->where('lorry_receipt_id', $hire->lorry_receipt_id)->firstOrFail();
    expect($delivery->memo_number)->toBe('MEMO-HTTP-1')
        ->and($delivery->pod_number)->toBe('MEMO-HTTP-1')
        ->and($delivery->status)->toBe(BrokerDeliveryStatus::Delivered)
        ->and($delivery->delivery_date?->toDateString())->toBe($memoDate)
        ->and($hire->lorryReceipt->fresh()->status)->toBe(LrStatus::Delivered)
        ->and(DocumentAttachment::query()
            ->where('parent_type', DocumentParentTypes::BROKER_DELIVERY)
            ->where('parent_id', $delivery->id)
            ->where('document_type', 'pod')
            ->exists())->toBeTrue();

    actAsMemoOperator($ctx);
    $this->get($register)
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('broker/lorry-hires/index')
            ->where('filters.pending_memo', true)
            ->has('lorryHires.data', 0));
});

test('good hires register exposes memo eligibility and the pending memo filter', function () {
    $ctx = brokerWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $hire = brokerCreateLorryHire($ctx);
    brokerSetBillingCustomer($hire->lorryReceipt, $ctx);
    actAsMemoOperator($ctx);

    $this->get(route('branch.broker.lorry-hires.index', ['pending_memo' => 1]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('permissions.can_assign_memo', true)
            ->where('urls.memo_store', route('branch.broker.deliveries.memo', absolute: false))
            ->where('lorryHires.data.0.id', $hire->id)
            ->where('lorryHires.data.0.memo_pending', true)
            ->where('lorryHires.data.0.memo_number', null));
});

test('legacy deliveries register URL redirects to good hires pending memo filter', function () {
    $ctx = brokerWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    actAsMemoOperator($ctx);

    $this->get(route('branch.broker.deliveries.index'))
        ->assertRedirect(route('branch.broker.lorry-hires.index', ['pending_memo' => 1], absolute: false));
});

test('memo / pod requires the memo number', function () {
    $ctx = brokerWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $hire = brokerCreateLorryHire($ctx);
    brokerSetBillingCustomer($hire->lorryReceipt, $ctx);
    actAsMemoOperator($ctx);

    $this->post(route('branch.broker.deliveries.memo'), [
        'lorry_receipt_ids' => [$hire->lorry_receipt_id],
        'memo_number' => '',
    ])->assertSessionHasErrors(['memo_number' => 'Enter the Memo / POD number.']);
});

/**
 * @param  array<string, mixed>  $ctx
 * @return array<string, mixed>
 */
function memoPodShowDelivery(array $ctx, string $hireId): array
{
    actAsMemoOperator($ctx);
    $delivery = [];
    test()->get(route('branch.broker.lorry-hires.show', $hireId))
        ->assertOk()
        ->assertInertia(function ($page) use (&$delivery): void {
            $delivery = $page->toArray()['props']['delivery'];
        });

    return $delivery;
}

test('mark delivered with memo / pod delivers and assigns in one step on the memo date', function () {
    $ctx = brokerWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $hire = brokerCreateLorryHire($ctx);
    brokerSetBillingCustomer($hire->lorryReceipt, $ctx);
    actAsMemoOperator($ctx);

    $this->post(route('branch.broker.deliveries.memo'), [
        'lorry_receipt_ids' => [$hire->lorry_receipt_id],
        'memo_number' => 'MEMO-ATOMIC-1',
        'memo_date' => now()->subDay()->toDateString(),
        'mark_delivered' => '1',
    ])->assertSessionHas('success', 'Memo / POD MEMO-ATOMIC-1 assigned to 1 Bilty; marked delivered.');

    $receipt = $hire->lorryReceipt->fresh('delivery');
    expect($receipt->status)->toBe(LrStatus::Delivered)
        ->and($receipt->delivered_at)->not->toBeNull()
        ->and($receipt->delivery?->status)->toBe(BrokerDeliveryStatus::Delivered)
        ->and($receipt->delivery?->memo_number)->toBe('MEMO-ATOMIC-1')
        ->and($receipt->delivery?->memo_date?->toDateString())->toBe(now()->subDay()->toDateString())
        ->and($receipt->delivery?->delivery_date?->toDateString())->toBe(now()->subDay()->toDateString());
});

test('memo / pod assignment may include already delivered bilties and preserves their delivery date', function () {
    $ctx = brokerWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $deliveredHire = brokerCreateLorryHire($ctx);
    $customer = brokerSetBillingCustomer($deliveredHire->lorryReceipt, $ctx);
    $openHire = brokerCreateLorryHire($ctx);
    brokerSetBillingCustomer($openHire->lorryReceipt, $ctx, $customer);
    $deliveredOn = now()->subDays(3)->toDateString();
    actAsMemoOperator($ctx);
    $this->post(route('branch.broker.deliveries.complete', $deliveredHire->lorry_receipt_id), [
        'delivery_date' => $deliveredOn,
    ])->assertSessionHasNoErrors();

    actAsMemoOperator($ctx);
    $this->post(route('branch.broker.deliveries.memo'), [
        'lorry_receipt_ids' => [$deliveredHire->lorry_receipt_id, $openHire->lorry_receipt_id],
        'memo_number' => 'MEMO-ATOMIC-2',
        'memo_date' => now()->toDateString(),
    ])->assertSessionHas('success');

    $delivered = $deliveredHire->lorryReceipt->fresh('delivery');
    $opened = $openHire->lorryReceipt->fresh('delivery');
    expect($delivered->delivery?->memo_number)->toBe('MEMO-ATOMIC-2')
        ->and($delivered->delivery?->delivery_date?->toDateString())->toBe($deliveredOn)
        ->and($opened->status)->toBe(LrStatus::Delivered)
        ->and($opened->delivery?->memo_number)->toBe('MEMO-ATOMIC-2');
});

test('mark delivered without memo / pod records today and keeps the memo assignable', function () {
    $ctx = brokerWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $hire = brokerCreateLorryHire($ctx);
    brokerSetBillingCustomer($hire->lorryReceipt, $ctx);
    $show = route('branch.broker.lorry-hires.show', $hire);
    actAsMemoOperator($ctx);

    $before = memoPodShowDelivery($ctx, $hire->id);
    expect($before['can_mark_delivered'])->toBeTrue()
        ->and($before['can_assign_memo'])->toBeTrue()
        ->and($before['is_delivered'])->toBeFalse();

    actAsMemoOperator($ctx);
    $this->from($show)
        ->post(route('branch.broker.deliveries.complete', $hire->lorry_receipt_id))
        ->assertRedirect($show)
        ->assertSessionHas('success', 'Bilty '.$hire->lorryReceipt->lr_number.' marked as delivered. Memo / POD can be assigned later.');

    $receipt = $hire->lorryReceipt->fresh('delivery');
    $today = now($ctx['company']->timezone ?: 'Asia/Kolkata')->toDateString();
    expect($receipt->status)->toBe(LrStatus::Delivered)
        ->and($receipt->delivery?->status)->toBe(BrokerDeliveryStatus::Delivered)
        ->and($receipt->delivery?->delivery_date?->toDateString())->toBe($today)
        ->and($receipt->delivery?->memo_number)->toBeNull();

    $after = memoPodShowDelivery($ctx, $hire->id);
    expect($after['can_mark_delivered'])->toBeFalse()
        ->and($after['can_assign_memo'])->toBeTrue()
        ->and($after['is_delivered'])->toBeTrue();

    actAsMemoOperator($ctx);
    $this->get(route('branch.broker.lorry-hires.edit', $hire))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('hire.adjustments_editable', true));
});

test('assigning memo / pod after delivery preserves the delivery date and status without a second record', function () {
    $ctx = brokerWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $hire = brokerCreateLorryHire($ctx);
    brokerSetBillingCustomer($hire->lorryReceipt, $ctx);
    $deliveredOn = now()->subDays(2)->toDateString();
    actAsMemoOperator($ctx);
    $this->post(route('branch.broker.deliveries.complete', $hire->lorry_receipt_id), ['delivery_date' => $deliveredOn])
        ->assertSessionHasNoErrors();

    actAsMemoOperator($ctx);
    $this->post(route('branch.broker.deliveries.memo'), [
        'lorry_receipt_ids' => [$hire->lorry_receipt_id],
        'memo_number' => 'MEMO-LATER-1',
        'memo_date' => now()->toDateString(),
    ])->assertSessionHasNoErrors();

    $deliveries = BrokerDelivery::withTrashed()->where('lorry_receipt_id', $hire->lorry_receipt_id)->get();
    expect($deliveries)->toHaveCount(1)
        ->and($deliveries->first()->status)->toBe(BrokerDeliveryStatus::Delivered)
        ->and($deliveries->first()->delivery_date?->toDateString())->toBe($deliveredOn)
        ->and($deliveries->first()->memo_number)->toBe('MEMO-LATER-1')
        ->and($deliveries->first()->memo_date?->toDateString())->toBe(now()->toDateString())
        ->and($hire->lorryReceipt->fresh()->status)->toBe(LrStatus::Delivered);

    expect(memoPodShowDelivery($ctx, $hire->id)['can_assign_memo'])->toBeFalse();
});

test('assigning memo / pod delivers the bilty on the same record and makes it invoiceable', function () {
    $ctx = brokerWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $hire = brokerCreateLorryHire($ctx);
    $customer = brokerSetBillingCustomer($hire->lorryReceipt, $ctx);
    actAsMemoOperator($ctx);
    $this->post(route('branch.broker.deliveries.memo'), [
        'lorry_receipt_ids' => [$hire->lorry_receipt_id],
        'memo_number' => 'MEMO-FIRST-1',
    ])->assertSessionHasNoErrors();

    $assigned = memoPodShowDelivery($ctx, $hire->id);
    expect($assigned['can_mark_delivered'])->toBeFalse()
        ->and($assigned['can_assign_memo'])->toBeFalse()
        ->and($assigned['is_delivered'])->toBeTrue();

    $deliveries = BrokerDelivery::withTrashed()->where('lorry_receipt_id', $hire->lorry_receipt_id)->get();
    expect($deliveries)->toHaveCount(1)
        ->and($deliveries->first()->status)->toBe(BrokerDeliveryStatus::Delivered)
        ->and($deliveries->first()->memo_number)->toBe('MEMO-FIRST-1');

    $eligible = app(BrokerInvoiceService::class)->listEligibleLorryReceipts($ctx['company'], $ctx['branch'], $customer->id);
    expect($eligible['with_memo']->pluck('id')->all())->toBe([$hire->lorry_receipt_id]);
});

test('a bilty cannot be delivered twice and keeps one live delivery record', function () {
    $ctx = brokerWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $hire = brokerCreateLorryHire($ctx);
    brokerSetBillingCustomer($hire->lorryReceipt, $ctx);
    actAsMemoOperator($ctx);
    $this->post(route('branch.broker.deliveries.complete', $hire->lorry_receipt_id))->assertSessionHasNoErrors();

    actAsMemoOperator($ctx);
    $this->post(route('branch.broker.deliveries.complete', $hire->lorry_receipt_id))
        ->assertSessionHasErrors(['delivery_date' => 'Lorry Receipt is already delivered.']);

    $delivery = BrokerDelivery::query()->where('lorry_receipt_id', $hire->lorry_receipt_id)->sole();
    expect(fn () => BrokerDelivery::query()->create([
        'company_id' => $delivery->company_id,
        'branch_id' => $delivery->branch_id,
        'lorry_receipt_id' => $delivery->lorry_receipt_id,
        'status' => BrokerDeliveryStatus::Delivered,
    ]))->toThrow(UniqueConstraintViolationException::class);
});

test('an invoiced bilty cannot receive a memo / pod', function () {
    brokerGrantInvoicePermissions();
    $ctx = brokerWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $hire = brokerCreateLorryHire($ctx);
    $customer = brokerSetBillingCustomer($hire->lorryReceipt, $ctx);
    brokerDeliverLr($hire->lorryReceipt, $ctx);
    app(BrokerInvoiceService::class)->createInvoice($ctx['company'], $ctx['branch'], $ctx['member'], [
        'billing_customer_party_id' => $customer->id,
        'lorry_receipt_ids' => [$hire->lorry_receipt_id],
    ]);

    $show = memoPodShowDelivery($ctx, $hire->id);
    expect($show['can_assign_memo'])->toBeFalse()
        ->and($show['can_mark_delivered'])->toBeFalse();

    actAsMemoOperator($ctx);
    $this->post(route('branch.broker.deliveries.memo'), [
        'lorry_receipt_ids' => [$hire->lorry_receipt_id],
        'memo_number' => 'MEMO-INVOICED',
    ])->assertSessionHasErrors('lorry_receipt_ids');

    expect($hire->lorryReceipt->fresh('delivery')->delivery?->memo_number)->toBeNull();
});

test('mark delivered and memo / pod require the delivery permission', function () {
    $ctx = brokerWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $hire = brokerCreateLorryHire($ctx);
    brokerSetBillingCustomer($hire->lorryReceipt, $ctx);
    rbacHttpAs($ctx['viewer'], $ctx);

    $this->post(route('branch.broker.deliveries.complete', $hire->lorry_receipt_id))->assertForbidden();
    rbacHttpAs($ctx['viewer'], $ctx);
    $this->post(route('branch.broker.deliveries.memo'), [
        'lorry_receipt_ids' => [$hire->lorry_receipt_id],
        'memo_number' => 'MEMO-DENIED',
        'mark_delivered' => '1',
    ])->assertForbidden();

    expect(BrokerDelivery::query()->where('lorry_receipt_id', $hire->lorry_receipt_id)->exists())->toBeFalse()
        ->and($hire->lorryReceipt->fresh()->status)->toBe(LrStatus::InProgress);
});

test('unauthorized users are refused before memo / pod and delivery validation runs', function () {
    $ctx = brokerWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $hire = brokerCreateLorryHire($ctx);

    rbacHttpAs($ctx['viewer'], $ctx);
    $this->post(route('branch.broker.deliveries.memo'), [])
        ->assertForbidden()
        ->assertSessionHasNoErrors();

    rbacHttpAs($ctx['viewer'], $ctx);
    $this->post(route('branch.broker.deliveries.complete', $hire->lorry_receipt_id), ['delivery_date' => 'not-a-date'])
        ->assertForbidden()
        ->assertSessionHasNoErrors();

    rbacHttpAs($ctx['viewer'], $ctx);
    $this->post(route('branch.broker.lorry-hires.memo-update', $hire), [])
        ->assertForbidden()
        ->assertSessionHasNoErrors();
});

test('mark delivered and memo / pod cannot reach another company bilty', function () {
    $other = brokerWorkspace();
    tripActivate($other['company'], $other['branch']);
    $foreignHire = brokerCreateLorryHire($other);
    brokerSetBillingCustomer($foreignHire->lorryReceipt, $other);

    $ctx = brokerWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    actAsMemoOperator($ctx);

    $this->post(route('branch.broker.deliveries.complete', $foreignHire->lorry_receipt_id))->assertNotFound();
    actAsMemoOperator($ctx);
    $this->post(route('branch.broker.deliveries.memo'), [
        'lorry_receipt_ids' => [$foreignHire->lorry_receipt_id],
        'memo_number' => 'MEMO-FOREIGN',
        'mark_delivered' => '1',
    ])->assertSessionHasErrors('lorry_receipt_ids');

    expect(BrokerDelivery::query()->where('lorry_receipt_id', $foreignHire->lorry_receipt_id)->exists())->toBeFalse()
        ->and($foreignHire->lorryReceipt->fresh()->status)->toBe(LrStatus::InProgress);
});

test('memo context shows the selected bilties table and redacts money for no-freight viewers', function () {
    $ctx = brokerWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $hire = brokerCreateLorryHire($ctx);
    brokerSetBillingCustomer($hire->lorryReceipt, $ctx);
    $context = route('branch.broker.deliveries.memo-context', ['lorry_receipt_ids' => [$hire->lorry_receipt_id]]);
    actAsMemoOperator($ctx);

    $this->getJson($context)
        ->assertOk()
        ->assertJsonPath('can_view_freight', true)
        ->assertJsonPath('receipts.0.lr_number', $hire->lorryReceipt->lr_number)
        ->assertJsonPath('receipts.0.bilty_amount', (string) $hire->lorryReceipt->freight_total)
        ->assertJsonPath('receipts.0.shortage', '0.00')
        ->assertJsonPath('receipts.0.damage', '0.00')
        ->assertJsonPath('totals.bilty_amount', (string) $hire->lorryReceipt->freight_total)
        ->assertJsonPath('totals.shortage', '0.00');

    $noFreight = rbacBranchPersona($ctx, 'customer.operator_no_freight', [
        PermissionCodes::BROKER_DELIVERY_VIEW,
        PermissionCodes::BROKER_DELIVERY_MANAGE,
    ]);
    rbacHttpAs($noFreight, $ctx);

    $this->getJson($context)
        ->assertOk()
        ->assertJsonPath('can_view_freight', false)
        ->assertJsonPath('receipts.0.lr_number', $hire->lorryReceipt->lr_number)
        ->assertJsonPath('receipts.0.freight_rate', null)
        ->assertJsonPath('receipts.0.bilty_amount', null)
        ->assertJsonPath('receipts.0.shortage', null)
        ->assertJsonPath('receipts.0.damage', null)
        ->assertJsonPath('totals', ['bilty_amount' => null, 'shortage' => null, 'damage' => null]);
});
