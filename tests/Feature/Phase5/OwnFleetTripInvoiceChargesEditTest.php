<?php

use App\Domains\Auth\WebSessionService;
use App\Domains\OwnFleet\Invoice\Exceptions\TripInvoiceConflictException;
use App\Domains\OwnFleet\Invoice\TripInvoicePaymentService;
use App\Domains\OwnFleet\Invoice\TripInvoiceService;
use App\Models\CustomerWebSession;
use App\Models\TripInvoice;
use App\Support\Audit\AuditEntry;
use App\Support\Tenant\TenantContextHolder;
use Database\Seeders\RbacSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\ValidationException;

require_once __DIR__.'/../../Support/OwnFleetTripHelpers.php';

beforeEach(function () {
    TenantContextHolder::clear();
    Cache::flush();
    (new RbacSeeder)->run();
    (new SubscriptionCatalogueSeeder)->run();
});

afterEach(function () {
    TenantContextHolder::clear();
});

function tripInvoiceForChargesEdit(array $ctx): TripInvoice
{
    tripEnsureCompanyGstSnapshot($ctx['company']);
    $customer = tripCreateBillingCustomer($ctx);
    $trip = tripCreatePendingTrip($ctx);
    $lr = $trip->lorryReceipt()->firstOrFail();
    tripAssignBillingCustomer($lr, $customer, $ctx);
    tripCompleteTrip($ctx, $trip->fresh());

    return app(TripInvoiceService::class)->createIndividual(
        $ctx['company'],
        $ctx['branch'],
        $ctx['member'],
        $lr->fresh()->id,
        [
            'number_mode' => 'manual',
            'manual_number' => 'CHG-'.uniqid(),
            'charges' => [[
                'charge_type' => 'detention',
                'description' => 'Initial detention',
                'amount' => '200',
            ]],
        ],
    );
}

test('pending invoice without payments allows charge edit with remark and audit', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $invoice = tripInvoiceForChargesEdit($ctx);
    $beforeAudit = AuditEntry::query()->count();

    $updated = app(TripInvoiceService::class)->updateCharges($invoice, $ctx['member'], [
        'edit_remark' => 'Customer agreed revised detention',
        'charges' => [[
            'charge_type' => 'demurrage',
            'description' => 'Revised demurrage',
            'amount' => '750',
        ]],
    ]);

    expect($updated->additional_charges_total)->toBe('750.00')
        ->and($updated->charges)->toHaveCount(1)
        ->and($updated->charges->first()->description)->toBe('Revised demurrage')
        ->and(AuditEntry::query()->count())->toBe($beforeAudit + 1);
});

test('charge revision preview matches the saved totals and does not persist', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $invoice = tripInvoiceForChargesEdit($ctx);
    $beforeCharges = (string) $invoice->additional_charges_total;
    $beforeTotal = (string) $invoice->invoice_total;
    $payload = [
        'charges' => [[
            'charge_type' => 'demurrage',
            'description' => 'Revised demurrage',
            'amount' => '750',
        ]],
    ];

    $preview = app(TripInvoiceService::class)->previewChargeRevision($invoice, $ctx['member'], $payload);

    expect($preview['revised']['additional_charges_total'])->toBe('750.00')
        ->and($invoice->fresh()->additional_charges_total)->toBe($beforeCharges)
        ->and((string) $invoice->fresh()->invoice_total)->toBe($beforeTotal)
        ->and(bccomp($preview['revised']['gst_amount'], $preview['previous']['gst_amount'], 2))->toBe(1);

    $updated = app(TripInvoiceService::class)->updateCharges($invoice, $ctx['member'], [
        'edit_remark' => 'Match the preview',
        ...$payload,
    ]);

    expect($updated->additional_charges_total)->toBe($preview['revised']['additional_charges_total'])
        ->and((string) $updated->gst_amount)->toBe($preview['revised']['gst_amount'])
        ->and((string) $updated->invoice_total)->toBe($preview['revised']['invoice_total']);
});

test('charge revision preview endpoint returns the revised figures without saving', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $invoice = tripInvoiceForChargesEdit($ctx);

    $this->flushSession();
    CustomerWebSession::query()->where('user_id', $ctx['member']->id)->delete();
    $this->actingAs($ctx['member']);
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($ctx['company'], $ctx['branch']);

    $this->postJson(route('branch.trip-invoices.charges.preview', $invoice), [
        'charges' => [[
            'charge_type' => 'halting',
            'description' => 'Halting at unload',
            'amount' => '100',
        ]],
    ])->assertOk()
        ->assertJsonPath('revised.additional_charges_total', '100.00')
        ->assertJsonPath('charges.0.label', 'Halting')
        ->assertJsonPath('charges.0.description', 'Halting at unload');

    expect((string) $invoice->fresh()->additional_charges_total)->toBe('200.00');
});

test('charge edit requires remark', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $invoice = tripInvoiceForChargesEdit($ctx);

    expect(fn () => app(TripInvoiceService::class)->updateCharges($invoice, $ctx['member'], [
        'edit_remark' => '   ',
        'charges' => [],
    ]))->toThrow(ValidationException::class);
});

test('first payment locks additional charge edits', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $invoice = tripInvoiceForChargesEdit($ctx);

    app(TripInvoicePaymentService::class)->record($invoice, $ctx['member'], [
        'amount_received' => '100',
    ]);

    $locked = $invoice->fresh();

    expect($locked->charges_locked_at)->not->toBeNull();

    expect(fn () => app(TripInvoiceService::class)->updateCharges($locked, $ctx['member'], [
        'edit_remark' => 'Too late',
        'charges' => [],
    ]))->toThrow(TripInvoiceConflictException::class);
});
