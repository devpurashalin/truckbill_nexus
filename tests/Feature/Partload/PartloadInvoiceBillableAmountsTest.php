<?php

use App\Domains\Auth\WebSessionService;
use App\Domains\Partload\Enums\PartloadFreightPaymentTerm;
use App\Domains\Partload\Invoice\PartloadInvoiceService;
use App\Domains\Rbac\PermissionCodes;
use App\Support\Tenant\TenantContextHolder;
use Database\Seeders\RbacSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Support\Facades\Cache;

require_once __DIR__.'/../../Support/PartloadHelpers.php';

beforeEach(function () {
    TenantContextHolder::clear();
    Cache::flush();
    (new RbacSeeder)->run();
    (new SubscriptionCatalogueSeeder)->run();
});

afterEach(function () {
    TenantContextHolder::clear();
});

/**
 * @return array<string, mixed>
 */
function partloadInvoiceReviewContext(): array
{
    $ctx = partloadWorkspace(['accounting']);
    foreach ([PermissionCodes::INVOICE_VIEW, PermissionCodes::INVOICE_CREATE, PermissionCodes::PLATFORM_VIEW_FREIGHT] as $code) {
        tripGrant('customer.admin', $code);
    }

    return $ctx;
}

it('bills a TBB booking at freight plus additional charges, matching the issued invoice', function (): void {
    $ctx = partloadInvoiceReviewContext();
    $lr = partloadCreateBilty($ctx, PartloadFreightPaymentTerm::ToBeBilled);
    $lr->forceFill(['additional_charges_total' => '250.00'])->save();

    $invoices = app(PartloadInvoiceService::class);
    $amounts = $invoices->billableAmounts($lr->fresh());

    expect($amounts)->toBe([
        'freight' => '1500.00',
        'charges' => '250.00',
        'line_total' => '1750.00',
        'from_delivery_receipt' => false,
    ]);

    $invoice = $invoices->create($ctx['company'], $ctx['branch'], $ctx['member'], [
        'lorry_receipt_ids' => [$lr->id],
    ]);

    expect((string) $invoice->taxable_total)->toBe($amounts['line_total']);
});

it('exposes the billable amounts and term label for invoice review on the create page', function (): void {
    $ctx = partloadInvoiceReviewContext();
    $lr = partloadCreateBilty($ctx, PartloadFreightPaymentTerm::ToBeBilled);
    $lr->forceFill(['additional_charges_total' => '250.00'])->save();

    $this->actingAs($ctx['member']);
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($ctx['company'], $ctx['branch']);

    $this->get(route('branch.partload.invoices.create'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('branch/partload/invoices/create')
            ->where('eligibleReceipts.0.id', $lr->id)
            ->where('eligibleReceipts.0.freight_amount', '1500.00')
            ->where('eligibleReceipts.0.charges_amount', '250.00')
            ->where('eligibleReceipts.0.freight_total', '1750.00')
            ->where('eligibleReceipts.0.freight_payment_term_label', PartloadFreightPaymentTerm::ToBeBilled->label())
            ->where('eligibleReceipts.0.billing_source_label', 'Booking (TBB)'));
});
