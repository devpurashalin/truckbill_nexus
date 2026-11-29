<?php

declare(strict_types=1);

/**
 * OwnFleet Parity Batch 4 — Customer Invoicing, GST, Consolidated/Bulk Invoices, TDS & Payments.
 *
 * Covers executable legacy OwnFleet scenarios across:
 * - Unit/Modules/InvoiceManagement/GstCalculatorTest.php (LEG-OWN-00450..00453)
 * - Feature/Api/InvoiceManagementTest.php (LEG-OWN-00790..00794, 00799..00816, 00820..00823)
 * - Feature/Api/BulkInvoiceTest.php (LEG-OWN-00875..00881)
 */

use App\Domains\Auth\WebSessionService;
use App\Domains\Company\Enums\BranchGstMode;
use App\Domains\Company\Enums\GstRegistrationType;
use App\Domains\Company\Enums\TaxLiability;
use App\Domains\Consignment\Enums\FreightRateType;
use App\Domains\Consignment\Enums\LrWorkflowContext;
use App\Domains\Consignment\LorryReceiptService;
use App\Domains\OwnFleet\Invoice\Enums\TripInvoiceParticularsMode;
use App\Domains\OwnFleet\Invoice\Enums\TripInvoicePaymentStatus;
use App\Domains\OwnFleet\Invoice\Enums\TripInvoiceStatus;
use App\Domains\OwnFleet\Invoice\Exceptions\TripInvoiceAuthorizationException;
use App\Domains\OwnFleet\Invoice\Exceptions\TripInvoiceConflictException;
use App\Domains\OwnFleet\Invoice\TripInvoicePaymentService;
use App\Domains\OwnFleet\Invoice\TripInvoiceService;
use App\Models\CustomerWebSession;
use App\Models\GstRate;
use App\Models\LorryReceipt;
use App\Models\Party;
use App\Models\State;
use App\Models\TripInvoice;
use App\Models\User;
use App\Support\Files\FileScanStatus;
use App\Support\Files\StoredFile;
use App\Support\Tenant\TenantContextHolder;
use Database\Seeders\IndiaGeographySeeder;
use Database\Seeders\RbacSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

require_once __DIR__.'/../../Support/OwnFleetTripHelpers.php';
require_once __DIR__.'/../../Support/RbacPersonaHelpers.php';

beforeEach(function () {
    TenantContextHolder::clear();
    Cache::flush();
    (new RbacSeeder)->run();
    (new SubscriptionCatalogueSeeder)->run();
    (new IndiaGeographySeeder)->run();
    $this->withoutMiddleware(PreventRequestForgery::class);
});

afterEach(function () {
    TenantContextHolder::clear();
});

function ownFleetInvHttpAs(User $user, array $ctx): void
{
    test()->flushSession();
    CustomerWebSession::query()->where('user_id', $user->id)->delete();
    test()->actingAs($user);
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($ctx['company'], $ctx['branch']);
}

function ownFleetCompletedLrForCustomer(array $ctx, Party $customer): LorryReceipt
{
    $trip = tripCreatePendingTrip($ctx);
    $lr = $trip->lorryReceipt()->firstOrFail();
    tripAssignBillingCustomer($lr, $customer, $ctx);
    tripCompleteTrip($ctx, $trip->fresh());

    return $lr->fresh();
}

test('[LEG-OWN-00450..00453, 00790..00791, 00809] TripInvoiceService applies CGST/SGST vs IGST, RCM freight-only billing, Unregistered/Composition zero GST, and branch GST override', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $rate18 = GstRate::query()->where('rate_percent', '18.000')->where('is_active', true)->first()
        ?? GstRate::query()->create([
            'rate_percent' => '18.000',
            'effective_from' => '2026-04-01',
            'version' => 1,
            'is_active' => true,
        ]);
    $invoices = app(TripInvoiceService::class);

    // 1. Forward Charge intra-state (MH company -> MH customer): splits 9% CGST + 9% SGST and collects GST.
    $mh = State::query()->where('code', 'MH')->firstOrFail();
    $gj = State::query()->where('code', 'GJ')->firstOrFail();
    $ctx['company']->forceFill([
        'state_id' => $mh->id,
        'state' => $mh->name,
        'gst_registration_type' => GstRegistrationType::Regular,
        'tax_liability' => TaxLiability::Fcm,
        'gstin' => '27AABCU9603R1ZV',
        'gst_rate_id' => $rate18->id,
        'gst_rate_snapshot' => $rate18->toSnapshot(),
    ])->save();
    $customerMh = tripCreateBillingCustomer($ctx, 'AABCP1111A');
    $customerMh->forceFill(['state_id' => $mh->id, 'state' => $mh->name])->save();
    $lr1 = ownFleetCompletedLrForCustomer($ctx, $customerMh);
    $invIntra = $invoices->createIndividual($ctx['company']->fresh(), $ctx['branch'], $ctx['member'], $lr1->id, [
        'number_mode' => 'manual',
        'manual_number' => 'GST-INTRA-1',
    ]);
    expect($invIntra->gst_rate_snapshot['supply_type'])->toBe('intra_state')
        ->and($invIntra->gst_rate_snapshot['cgst_amount'])->toBe('1080.00')
        ->and($invIntra->gst_rate_snapshot['sgst_amount'])->toBe('1080.00')
        ->and($invIntra->gst_rate_snapshot['igst_amount'])->toBe('0.00')
        ->and($invIntra->gst_amount)->toBe('2160.00')
        ->and($invIntra->invoice_total)->toBe('14160.00');

    // 2. Forward Charge inter-state (MH company -> GJ customer): applies 18% IGST.
    $customerGj = tripCreateBillingCustomer($ctx, 'AABCP2222B');
    $customerGj->forceFill(['state_id' => $gj->id, 'state' => $gj->name])->save();
    $lr2 = ownFleetCompletedLrForCustomer($ctx, $customerGj);
    $invInter = $invoices->createIndividual($ctx['company']->fresh(), $ctx['branch'], $ctx['member'], $lr2->id, [
        'number_mode' => 'manual',
        'manual_number' => 'GST-INTER-1',
    ]);
    expect($invInter->gst_rate_snapshot['supply_type'])->toBe('inter_state')
        ->and($invInter->gst_rate_snapshot['igst_amount'])->toBe('2160.00')
        ->and($invInter->gst_rate_snapshot['cgst_amount'])->toBe('0.00')
        ->and($invInter->invoice_total)->toBe('14160.00');

    // 3. Branch independent override to Reverse Charge (RCM) without customer GSTIN: displays GST in snapshot, charges freight only.
    $ctx['branch']->forceFill([
        'gst_mode' => BranchGstMode::Independent,
        'gst_registration_type' => GstRegistrationType::Regular,
        'tax_liability' => TaxLiability::Rcm,
        'gstin' => '24AABCU9603R1ZX',
        'gst_rate_id' => $rate18->id,
        'gst_rate_snapshot' => $rate18->toSnapshot(),
    ])->save();
    $customerNoGst = tripCreateBillingCustomer($ctx, 'AABCP3333C');
    $customerNoGst->forceFill(['gstin' => null])->save();
    $lr3 = ownFleetCompletedLrForCustomer($ctx, $customerNoGst);
    $invRcm = $invoices->createIndividual($ctx['company']->fresh(), $ctx['branch']->fresh(), $ctx['member'], $lr3->id, [
        'number_mode' => 'manual',
        'manual_number' => 'GST-RCM-1',
    ]);
    expect($invRcm->gst_rate_snapshot['tax_liability'])->toBe(TaxLiability::Rcm->value)
        ->and($invRcm->gst_amount)->toBe('2160.00')
        ->and($invRcm->invoice_total)->toBe('12000.00');

    // 4. Composition & Unregistered skip GST completely.
    foreach ([GstRegistrationType::Composition, GstRegistrationType::Unregistered] as $idx => $regType) {
        $ctx['branch']->forceFill([
            'gst_mode' => BranchGstMode::Independent,
            'gst_registration_type' => $regType,
            'tax_liability' => TaxLiability::Fcm,
            'gstin' => $regType === GstRegistrationType::Composition ? '27AABCU9603R1ZV' : null,
            'gst_rate_id' => $rate18->id,
            'gst_rate_snapshot' => $rate18->toSnapshot(),
        ])->save();
        $lr = ownFleetCompletedLrForCustomer($ctx, $customerMh);
        $inv = $invoices->createIndividual($ctx['company']->fresh(), $ctx['branch']->fresh(), $ctx['member'], $lr->id, [
            'number_mode' => 'manual',
            'manual_number' => 'GST-EXEMPT-'.$idx,
        ]);
        expect($inv->gst_amount)->toBe('0.00')
            ->and($inv->invoice_total)->toBe('12000.00');
    }
});

test('[LEG-OWN-00792..00794, 00799..00808, 00875..00881] consolidated billing, combined particulars, charges lifecycle, edit locks, cancellation unbilling, and HTTP pages', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    tripEnsureCompanyGstSnapshot($ctx['company']);
    $invoices = app(TripInvoiceService::class);

    $custA = tripCreateBillingCustomer($ctx, 'AABCP4444D');
    $custB = tripCreateBillingCustomer($ctx, 'AABCP5555E');

    // Complete 2 LRs for Customer A and 1 LR for Customer B sequentially (1 active trip per vehicle).
    $lrA1 = ownFleetCompletedLrForCustomer($ctx, $custA);
    $lrA2 = ownFleetCompletedLrForCustomer($ctx, $custA);
    $lrB1 = ownFleetCompletedLrForCustomer($ctx, $custB);

    // Non-completed Trip LR is NOT invoice-eligible and rejects invoicing.
    $pendingTrip = tripCreatePendingTrip($ctx);
    $pendingLr = $pendingTrip->lorryReceipt()->firstOrFail();
    tripAssignBillingCustomer($pendingLr, $custA, $ctx);
    expect(fn () => $invoices->createIndividual($ctx['company'], $ctx['branch'], $ctx['member'], $pendingLr->id, []))
        ->toThrow(TripInvoiceConflictException::class);

    // Eligible LRs filtered by billing customer returns only Customer A's unbilled completed LRs.
    $eligibleA = $invoices->listInvoiceEligibleLorryReceipts($ctx['company'], $ctx['branch'], $custA->id);
    expect($eligibleA->pluck('id')->all())->toContain($lrA1->id, $lrA2->id)
        ->and($eligibleA->pluck('id')->all())->not->toContain($lrB1->id, $pendingLr->id);

    // Reject blank description / non-positive custom charge amount.
    expect(fn () => $invoices->createConsolidated($ctx['company'], $ctx['branch'], $ctx['member'], [$lrA1->id, $lrA2->id], [
        'charges' => [['charge_type' => 'detention', 'description' => '   ', 'amount' => '0']],
    ]))->toThrow(ValidationException::class);

    // Consolidated invoice with combined_freight particulars & custom charge.
    $consolidated = $invoices->createConsolidated($ctx['company'], $ctx['branch'], $ctx['member'], [$lrA1->id, $lrA2->id], [
        'particulars_mode' => TripInvoiceParticularsMode::CombinedFreight->value,
        'number_mode' => 'manual',
        'manual_number' => 'CONS-1001',
        'charges' => [['charge_type' => 'detention', 'description' => 'Yard detention', 'amount' => '1000']],
    ]);
    expect($consolidated->lines)->toHaveCount(2)
        ->and($consolidated->particulars_mode)->toBe(TripInvoiceParticularsMode::CombinedFreight)
        ->and($consolidated->base_freight_total)->toBe('24000.00')
        ->and($consolidated->additional_charges_total)->toBe('1000.00');

    // Duplicate manual invoice number rejected.
    expect(fn () => $invoices->createIndividual($ctx['company'], $ctx['branch'], $ctx['member'], $lrB1->id, [
        'number_mode' => 'manual',
        'manual_number' => 'CONS-1001',
    ]))->toThrow(TripInvoiceConflictException::class);

    // Update charges, then clear all additional charges.
    $updated = $invoices->updateCharges($consolidated, $ctx['member'], [
        'edit_remark' => 'Updated halting',
        'charges' => [['charge_type' => 'halting', 'description' => 'Overnight halt', 'amount' => '500']],
    ]);
    expect($updated->additional_charges_total)->toBe('500.00');

    $cleared = $invoices->updateCharges($updated, $ctx['member'], [
        'edit_remark' => 'Waived charges',
        'charges' => [],
    ]);
    expect($cleared->additional_charges_total)->toBe('0.00');

    // Cancelling consolidated invoice unbills both LRs and blocks subsequent charge edits.
    $cancelled = $invoices->cancel($cleared, $ctx['member'], 'Re-bill individually');
    expect($cancelled->status)->toBe(TripInvoiceStatus::Cancelled);
    expect(fn () => $invoices->updateCharges($cancelled, $ctx['member'], [
        'edit_remark' => 'Blocked on cancelled',
        'charges' => [],
    ]))->toThrow(TripInvoiceConflictException::class);

    $reEligibleA = $invoices->listInvoiceEligibleLorryReceipts($ctx['company'], $ctx['branch'], $custA->id);
    expect($reEligibleA->pluck('id')->all())->toContain($lrA1->id, $lrA2->id);

    // Consolidated create rejects < 2 LRs & unauthorized viewer; HTTP index/create/store endpoints work end-to-end.
    expect(fn () => $invoices->createConsolidated($ctx['company'], $ctx['branch'], $ctx['member'], [$lrA1->id], []))
        ->toThrow(ValidationException::class);
    expect(fn () => $invoices->createConsolidated($ctx['company'], $ctx['branch'], $ctx['viewer'], [$lrA1->id, $lrA2->id], []))
        ->toThrow(TripInvoiceAuthorizationException::class);

    ownFleetInvHttpAs($ctx['member'], $ctx);
    $this->get(route('branch.trip-invoices.create'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('branch/trip-invoices/create'));

    ownFleetInvHttpAs($ctx['member'], $ctx);
    $this->post(route('branch.trip-invoices.store-consolidated'), [
        'lorry_receipt_ids' => [$lrA1->id, $lrA2->id],
        'particulars_mode' => TripInvoiceParticularsMode::CombinedFreight->value,
        'number_mode' => 'manual',
        'manual_number' => 'CONS-HTTP-2002',
    ])->assertRedirect()->assertSessionHasNoErrors();
    expect(TripInvoice::query()->where('company_id', $ctx['company']->id)->where('invoice_number', 'CONS-HTTP-2002')->exists())->toBeTrue();

    ownFleetInvHttpAs($ctx['member'], $ctx);
    $this->get(route('branch.trip-invoices.index'))
        ->assertRedirect(route('branch.invoices.index', ['source' => 'own_fleet']));

    ownFleetInvHttpAs($ctx['member'], $ctx);
    $this->get(route('branch.invoices.index', ['source' => 'own_fleet']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('branch/invoices/index'));

    // Invoiced OwnFleet LR blocks financial mutations via LorryReceiptService (LEG-OWN-00807).
    tripActivate($ctx['company'], $ctx['branch']);
    $lrA1Fresh = $lrA1->fresh(['goodsRows']);
    expect(fn () => app(LorryReceiptService::class)->update($lrA1Fresh, $ctx['member'], [
        'workflow_context' => LrWorkflowContext::OwnFleet->value,
        'vehicle_id' => $lrA1Fresh->vehicle_id,
        'lr_date' => $lrA1Fresh->lr_date->toDateString(),
        'from_station_id' => $lrA1Fresh->from_station_id,
        'to_station_id' => $lrA1Fresh->to_station_id,
        'billing_customer_party_id' => $custA->id,
        'edit_remark' => 'Attempt invoiced LR freight rewrite',
        'goods' => [[
            'goods_type_id' => $ctx['goodsType']->id,
            'package_type_id' => $ctx['packageType']->id,
            'goods_description' => 'Updated Freight Attempt',
            'package_count' => 1,
            'actual_weight' => 1000,
            'charged_weight' => 1000,
            'freight_rate_type' => FreightRateType::FixedAmount->value,
            'freight_rate' => 99999,
        ]],
    ]))->toThrow(ValidationException::class);
});

test('[LEG-OWN-00810..00816, 00820..00823] payments, TDS 194C cumulative cap, shortage/discount deductions, signature print, and latest-only soft-delete rules', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    tripEnsureCompanyGstSnapshot($ctx['company']);
    $invoices = app(TripInvoiceService::class);
    $payments = app(TripInvoicePaymentService::class);

    $sig = StoredFile::query()->create([
        'id' => (string) Str::uuid(),
        'company_id' => $ctx['company']->id,
        'disk' => 'local',
        'path' => 'companies/inv-sig.png',
        'original_name' => 'inv-sig.png',
        'mime_type' => 'image/png',
        'extension' => 'png',
        'size_bytes' => 128,
        'checksum_sha256' => hash('sha256', 'inv-sig'),
        'scan_status' => FileScanStatus::Available->value,
        'uploaded_by_user_id' => $ctx['owner']->id,
    ]);
    $ctx['company']->forceFill(['signature_file_id' => $sig->id])->save();

    $customer = tripCreateBillingCustomer($ctx, 'AABCP6666F');
    $lr1 = ownFleetCompletedLrForCustomer($ctx, $customer);
    $lr2 = ownFleetCompletedLrForCustomer($ctx, $customer);

    $inv1 = $invoices->createIndividual($ctx['company'], $ctx['branch'], $ctx['member'], $lr1->id, [
        'number_mode' => 'manual',
        'manual_number' => 'DEL-INV-1',
    ]);
    $inv2 = $invoices->createIndividual($ctx['company'], $ctx['branch'], $ctx['member'], $lr2->id, [
        'number_mode' => 'manual',
        'manual_number' => 'DEL-INV-2',
    ]);

    // Non-latest invoice cannot be soft-deleted.
    expect(fn () => $invoices->softDelete($inv1, $ctx['member']))
        ->toThrow(TripInvoiceConflictException::class);

    // Record multi-part payments with TDS + shortage_damage + discount & reason; enforce cumulative TDS <= base freight.
    $payments->record($inv1, $ctx['member'], [
        'amount_received' => '5000.00',
        'tds_amount' => '120.00',
        'shortage_damage' => '200.00',
        'discount' => '100.00',
        'discount_reason' => 'Early settlement discount',
    ]);
    $inv1Fresh = $inv1->fresh();
    expect($inv1Fresh->payment_status)->toBe(TripInvoicePaymentStatus::Partial)
        ->and($inv1Fresh->tds_received_total)->toBe('120.00')
        ->and($inv1Fresh->deductions_total)->toBe('300.00');

    // Invoice with payments cannot be soft-deleted or have charges updated; negative/invalid deductions & cumulative TDS cap rejected.
    expect(fn () => $invoices->updateCharges($inv1Fresh, $ctx['member'], [
        'edit_remark' => 'Blocked after payment',
        'charges' => [['charge_type' => 'detention', 'description' => 'After pay', 'amount' => '100']],
    ]))->toThrow(TripInvoiceConflictException::class);

    expect(fn () => $payments->record($inv1Fresh, $ctx['member'], [
        'amount_received' => '100.00',
        'tds_amount' => '-10.00',
    ]))->toThrow(ValidationException::class);

    expect(fn () => $payments->record($inv1Fresh, $ctx['member'], [
        'amount_received' => '100.00',
        'shortage_damage' => '-5.00',
    ]))->toThrow(ValidationException::class);

    expect(fn () => $payments->record($inv1Fresh, $ctx['member'], [
        'amount_received' => '100.00',
        'discount' => '50.00',
        'discount_reason' => '',
    ]))->toThrow(ValidationException::class);

    expect(fn () => $payments->record($inv1Fresh, $ctx['member'], [
        'amount_received' => '0',
        'tds_amount' => '0',
        'shortage_damage' => '0',
        'discount' => '0',
    ]))->toThrow(ValidationException::class);

    expect(fn () => $payments->record($inv1Fresh, $ctx['member'], [
        'amount_received' => '50000.00',
    ]))->toThrow(TripInvoiceConflictException::class);

    expect(fn () => $payments->record($inv1Fresh, $ctx['member'], [
        'amount_received' => '0',
        'tds_amount' => '12000.00',
    ]))->toThrow(TripInvoiceConflictException::class);

    // Soft-delete latest unpaid invoice ($inv2) frees its number and excludes from search().
    $invoices->softDelete($inv2, $ctx['member']);
    expect(TripInvoice::query()->whereKey($inv2->id)->whereNull('deleted_at')->exists())->toBeFalse()
        ->and($invoices->search($ctx['company'], $ctx['branch'])->total())->toBe(1);

    // Paid/partial invoice ($inv1) is now latest, yet blocked from soft-delete because it has payments.
    expect(fn () => $invoices->softDelete($inv1Fresh, $ctx['member']))
        ->toThrow(TripInvoiceConflictException::class);

    // Invoice show & print endpoints render deductions and signature URL cleanly.
    ownFleetInvHttpAs($ctx['member'], $ctx);
    $this->get(route('branch.trip-invoices.show', [$inv1Fresh]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('invoice.tds_received_total', '120.00')
            ->where('invoice.deductions_total', '300.00'));

    ownFleetInvHttpAs($ctx['member'], $ctx);
    $this->get(route('branch.trip-invoices.print', [$inv1Fresh]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('branch/trip-invoices/print')
            ->where('company.signature_url', fn ($u) => is_string($u) && $u !== ''));
});
