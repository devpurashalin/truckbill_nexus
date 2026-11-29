<?php

/**
 * Legacy reference: legacy/truckbill_broker/tests/Unit/LorryReceiptCalculationServiceTest.php
 * and docs/Truckbill (Broker) - Calculations.md (customer actual_amount / amount).
 *
 * Nexus stores weights in KG; scenarios use MT-equivalent inputs via FreightCalculator.
 */

use App\Domains\Broker\Adjustment\BrokerAdjustmentService;
use App\Domains\Broker\Invoice\BrokerInvoiceService;
use App\Domains\Broker\LorryHire\LorryHireService;
use App\Domains\Consignment\Enums\FreightRateSemantics;
use App\Domains\Consignment\Enums\FreightRateType;
use App\Domains\Consignment\Freight\FreightCalculator;
use App\Domains\Consignment\LorryReceiptService;
use App\Domains\Rbac\PermissionCodes;
use App\Support\Tenant\TenantContextHolder;
use Database\Seeders\RbacSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\TdsReferenceRulesSeeder;
use Illuminate\Support\Facades\Cache;

require_once __DIR__.'/../../Support/BrokerLorryHireHelpers.php';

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

test('[LEG-BRO-00021] legacy LR store fixed amount sets line freight from amount', function () {
    $calc = new FreightCalculator;

    expect($calc->compute(FreightRateType::FixedAmount, '5000'))->toBe('5000.00');
});

test('[LEG-BRO-00022] legacy LR store variable uses rate times charged weight in mt semantics', function () {
    $calc = new FreightCalculator;

    // 8 MT charged × 100 rate (per MT) = 800.00
    expect($calc->compute(
        FreightRateType::PerChargedWeight,
        '100',
        null,
        null,
        '8000',
        FreightRateSemantics::WeightMt,
    ))->toBe('800.00');
});

test('[LEG-BRO-00023] LR variable freight with shortage/damage deduction adjusts net customer invoice balance', function () {
    $ctx = brokerWorkspace();
    brokerGrantLorryHirePermissions();
    brokerGrantDeliveryAdjustmentPermissions();
    brokerGrantInvoicePermissions();
    tripGrant('customer.admin', PermissionCodes::LR_EDIT);

    $market = brokerCreateTransporterAndMarketVehicle($ctx);
    $lr = brokerCreateBrokerLrOnVehicle($ctx, $market['vehicle'], [[
        'goods_type_id' => $ctx['goodsType']->id,
        'package_type_id' => $ctx['packageType']->id,
        'goods_description' => 'Cement bags',
        'package_count' => 20,
        'actual_weight' => 10000,
        'charged_weight' => 10000,
        'freight_rate_type' => FreightRateType::PerChargedWeight->value,
        'freight_rate' => 500,
    ]]);

    expect((string) $lr->freight_total)->toBe('5000.00');

    $hire = app(LorryHireService::class)->createFromLorryReceipt(
        $lr,
        $ctx['member'],
        brokerHirePayloadFromLr($lr),
    );

    $delivered = brokerDeliverLr($lr, $ctx, 'MEMO-VAR-DED');

    app(BrokerAdjustmentService::class)->syncFixedAdjustments(
        $hire->fresh(),
        $ctx['member'],
        ['shortage' => '350.00'],
        'Shortage deduction on variable LR',
    );

    $invoice = app(BrokerInvoiceService::class)->createInvoice(
        $ctx['company'],
        $ctx['branch'],
        $ctx['member'],
        [
            'lorry_receipt_ids' => [$delivered->id],
            'billing_customer_party_id' => $delivered->billing_customer_party_id,
            'invoice_date' => now()->toDateString(),
            'gst_tax_mode' => 'rcm',
        ],
    );

    expect((string) $invoice->taxable_total)->toBe('4650.00')
        ->and((string) $invoice->invoice_total)->toBe('4650.00');
});

test('[LEG-BRO-00024] legacy LR update uses min loading and charged weight basis for variable freight', function () {
    $calc = new FreightCalculator;

    // min(12 MT actual, 10 MT charged) billable basis → 10 MT × 50 = 500.00
    expect($calc->compute(
        FreightRateType::PerChargedWeight,
        '50',
        null,
        '12000',
        '10000',
        FreightRateSemantics::WeightMt,
    ))->toBe('500.00');

    // Equal weights: 10 MT × 100 = 1000.00
    expect($calc->compute(
        FreightRateType::PerChargedWeight,
        '100',
        null,
        '10000',
        '10000',
        FreightRateSemantics::WeightMt,
    ))->toBe('1000.00');
});

test('[LEG-BRO-00025] legacy transporter FR variable uses min weight for tr_amount per charged weight rate', function () {
    $calc = new FreightCalculator;

    expect($calc->compute(
        FreightRateType::PerChargedWeight,
        '100',
        null,
        '12000',
        '9000',
        FreightRateSemantics::WeightMt,
    ))->toBe('900.00');
});

test('[LEG-BRO-00026] LR update with fixed amount and deduction adjusts customer invoice', function () {
    $ctx = brokerWorkspace();
    brokerGrantLorryHirePermissions();
    brokerGrantDeliveryAdjustmentPermissions();
    brokerGrantInvoicePermissions();
    tripGrant('customer.admin', PermissionCodes::LR_EDIT);

    $market = brokerCreateTransporterAndMarketVehicle($ctx);
    $lr = brokerCreateBrokerLrOnVehicle($ctx, $market['vehicle'], [[
        'goods_type_id' => $ctx['goodsType']->id,
        'package_type_id' => $ctx['packageType']->id,
        'goods_description' => 'Steel plates',
        'package_count' => 10,
        'actual_weight' => 8000,
        'charged_weight' => 10000,
        'freight_rate_type' => FreightRateType::FixedAmount->value,
        'freight_rate' => 7000,
    ]]);

    $updatedLr = app(LorryReceiptService::class)->update($lr, $ctx['member'], [
        'lr_date' => $lr->lr_date->toDateString(),
        'vehicle_id' => $lr->vehicle_id,
        'from_station_id' => $lr->from_station_id,
        'to_station_id' => $lr->to_station_id,
        'consignor_party_id' => $lr->consignor_party_id,
        'consignee_party_id' => $lr->consignee_party_id,
        'billing_customer_party_id' => $lr->billing_customer_party_id,
        'intended_payee_type' => $lr->intended_payee_type ?? 'agency',
        'intended_payee_party_id' => $lr->intended_payee_party_id ?? $market['transporter']->id,
        'goods' => [[
            'goods_type_id' => $ctx['goodsType']->id,
            'package_type_id' => $ctx['packageType']->id,
            'goods_description' => 'Steel plates updated',
            'package_count' => 10,
            'actual_weight' => 8000,
            'charged_weight' => 10000,
            'freight_rate_type' => FreightRateType::FixedAmount->value,
            'freight_rate' => 8500,
        ]],
    ]);
    expect((string) $updatedLr->freight_total)->toBe('8500.00');

    $hire = app(LorryHireService::class)->createFromLorryReceipt(
        $updatedLr,
        $ctx['member'],
        brokerHirePayloadFromLr($updatedLr),
    );

    $delivered = brokerDeliverLr($updatedLr, $ctx, 'MEMO-FIX-DED');

    app(BrokerAdjustmentService::class)->syncFixedAdjustments(
        $hire->fresh(),
        $ctx['member'],
        ['damage' => '500.00'],
        'Damage deduction on updated fixed LR',
    );

    $invoice = app(BrokerInvoiceService::class)->createInvoice(
        $ctx['company'],
        $ctx['branch'],
        $ctx['member'],
        [
            'lorry_receipt_ids' => [$delivered->id],
            'billing_customer_party_id' => $delivered->billing_customer_party_id,
            'invoice_date' => now()->toDateString(),
            'gst_tax_mode' => 'rcm',
        ],
    );

    expect((string) $invoice->taxable_total)->toBe('8000.00')
        ->and((string) $invoice->invoice_total)->toBe('8000.00');
});
