<?php

use App\Domains\Auth\WebSessionService;
use App\Domains\Partload\Challan\PartloadChallanService;
use App\Domains\Partload\Enums\PartloadFreightPaymentTerm;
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

function partloadChallanReviewAuth(array $ctx): void
{
    test()->actingAs($ctx['member']);
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($ctx['company'], $ctx['branch']);
}

it('offers eligible Bilties with loading quantities and term labels for challan review', function (): void {
    $ctx = partloadWorkspace();
    $lr = partloadCreateBilty($ctx, PartloadFreightPaymentTerm::ToPay);
    partloadChallanReviewAuth($ctx);

    $this->get(route('branch.partload.challans.create'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('partload/challans/create')
            ->where('eligibleBilties.0.id', $lr->id)
            ->where('eligibleBilties.0.packages', '5.000')
            ->where('eligibleBilties.0.weight_kg', '1000.000')
            ->where('eligibleBilties.0.freight_payment_term_label', PartloadFreightPaymentTerm::ToPay->label()));
});

it('shows loaded quantities for Bilties already on a draft challan being edited', function (): void {
    $ctx = partloadWorkspace();
    $lr = partloadCreateBilty($ctx, PartloadFreightPaymentTerm::Paid);
    $challan = app(PartloadChallanService::class)->create($ctx['company'], $ctx['branch'], $ctx['member'], [
        'from_station_id' => $ctx['fromStation']->id,
        'to_station_id' => $ctx['toStation']->id,
        'vehicle_id' => $ctx['vehicle']->id,
        'driver_party_id' => $ctx['primaryDriver']->id,
        'lorry_receipt_ids' => [$lr->id],
        'dispatch' => false,
    ]);
    $line = $challan->lines()->firstOrFail();
    partloadChallanReviewAuth($ctx);

    $this->get(route('branch.partload.challans.edit', $challan))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('partload/challans/edit')
            ->where('eligibleBilties.0.id', $lr->id)
            ->where('eligibleBilties.0.packages', (string) $line->packages)
            ->where('eligibleBilties.0.weight_kg', (string) $line->weight_kg)
            ->where('challan.lines.0.freight_payment_term_label', PartloadFreightPaymentTerm::Paid->label()));
});
