<?php

use App\Domains\Broker\LorryHire\LorryHireRevisionService;
use App\Domains\Tds\Enums\TdsPeriodStatus;
use App\Domains\Tds\TdsPeriodService;
use App\Support\Tenant\TenantContextHolder;
use Carbon\CarbonImmutable;
use Database\Seeders\RbacSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\TdsReferenceRulesSeeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\ValidationException;

require_once __DIR__.'/../Support/BrokerLorryHireHelpers.php';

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

test('company tds submission day drives period lock date and auto lock', function () {
    $ctx = brokerWorkspace();
    $ctx['company']->forceFill(['tds_submission_day' => 5])->save();

    $service = app(TdsPeriodService::class);
    expect($service->submissionDay($ctx['company']))->toBe(5);

    $this->travelTo(CarbonImmutable::parse('2026-04-10', 'Asia/Kolkata'));
    $period = $service->ensurePeriod($ctx['company'], CarbonImmutable::parse('2026-03-15', 'Asia/Kolkata'));

    expect($period->period_year)->toBe(2026)
        ->and($period->period_month)->toBe(3)
        ->and($period->locks_on->toDateString())->toBe('2026-04-05')
        ->and($period->status)->toBe(TdsPeriodStatus::Locked);
});

test('locked tds period can be submitted with challan reference', function () {
    $ctx = brokerWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    brokerGrantLorryHirePermissions();
    $hire = brokerCreateLorryHire($ctx);
    $hire->forceFill(['tds_amount' => '100.00'])->save();

    $service = app(TdsPeriodService::class);
    $period = $service->ensurePeriod(
        $ctx['company'],
        CarbonImmutable::parse($hire->lorryReceipt->lr_date->format('Y-m-d'), 'Asia/Kolkata'),
        $ctx['member'],
    );
    $service->lock($period, $ctx['member'], ['remark' => 'Month close']);
    $submitted = $service->submit($period->fresh(), $ctx['member'], [
        'tds_submitted' => '100.00',
        'challan_reference' => 'CHALLAN-1',
        'submission_date' => now()->toDateString(),
    ]);

    expect($submitted->status)->toBe(TdsPeriodStatus::Submitted)
        ->and($submitted->challan_reference)->toBe('CHALLAN-1')
        ->and($submitted->total_deducted)->toBe('100.00')
        ->and($submitted->pending_liability)->toBe('0.00');
});

test('lorry hire revision service resolves company tds submission day', function () {
    $ctx = brokerWorkspace();
    $ctx['company']->forceFill(['tds_submission_day' => 10])->save();

    expect(app(LorryHireRevisionService::class)->resolvedTdsSubmissionDay($ctx['company']->fresh()))
        ->toBe(10);
});

test('assert open for mutation rejects locked periods', function () {
    $ctx = brokerWorkspace();
    $service = app(TdsPeriodService::class);
    $period = $service->ensurePeriod($ctx['company'], CarbonImmutable::parse('2026-01-10', 'Asia/Kolkata'));
    expect($period->status)->toBe(TdsPeriodStatus::Locked);

    expect(fn () => $service->assertOpenForMutation($ctx['company'], '2026-01-15'))
        ->toThrow(ValidationException::class, 'Unauthorized changes affecting finalized TDS liability are blocked.');
});
