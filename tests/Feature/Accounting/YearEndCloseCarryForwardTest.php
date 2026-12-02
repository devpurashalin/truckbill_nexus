<?php

use App\Domains\Accounting\AccountingPeriodService;
use App\Domains\Accounting\AccountingWorkspaceService;
use App\Domains\Accounting\Enums\AccountingPeriodStatus;
use App\Domains\Accounting\Enums\AccountingVoucherType;
use App\Domains\Accounting\VoucherPostingService;
use App\Domains\Accounting\YearEndCloseService;
use App\Models\AccountingPeriod;
use App\Models\AccountingPostingLink;
use App\Models\AccountingVoucher;
use App\Models\GlLedger;
use App\Support\Tenant\TenantContextHolder;
use Carbon\CarbonImmutable;
use Database\Seeders\RbacSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;

require_once __DIR__.'/../../Support/OwnFleetTripHelpers.php';

beforeEach(function () {
    TenantContextHolder::clear();
    Cache::flush();
    (new RbacSeeder)->run();
    (new SubscriptionCatalogueSeeder)->run();
    $now = CarbonImmutable::parse('2026-06-15 10:00:00', 'Asia/Kolkata');
    CarbonImmutable::setTestNow($now);
    Carbon::setTestNow($now);
});

afterEach(function () {
    CarbonImmutable::setTestNow();
    Carbon::setTestNow();
    TenantContextHolder::clear();
});

test('closing a financial year carries balance sheet openings without changing prior profit', function () {
    $ctx = tripWorkspace(['broker'], ['accounting']);
    $workspace = app(AccountingWorkspaceService::class);
    $workspace->bootstrap($ctx['company']);
    $periods = app(AccountingPeriodService::class);
    $period = $periods->ensureCurrentFinancialYear($ctx['company'], CarbonImmutable::parse('2026-06-15', 'Asia/Kolkata'));

    $cash = GlLedger::query()->where('company_id', $ctx['company']->id)->where('name', 'Cash')->firstOrFail();
    $capital = GlLedger::query()->where('company_id', $ctx['company']->id)->where('name', 'Capital')->firstOrFail();
    $freight = GlLedger::query()->where('company_id', $ctx['company']->id)->where('name', 'Freight Income')->firstOrFail();
    $diesel = GlLedger::query()->where('company_id', $ctx['company']->id)->where('name', 'Diesel Expenses')->firstOrFail();
    $retained = GlLedger::query()->where('company_id', $ctx['company']->id)->where('name', 'Retained Earnings')->firstOrFail();
    $posting = app(VoucherPostingService::class);

    $posting->postManual($ctx['company'], $ctx['owner'], [
        'voucher_type' => AccountingVoucherType::Journal,
        'voucher_date' => '2026-06-15',
        'narration' => 'Capital introduced',
        'source_type' => 'test.year_end',
        'source_id' => 'capital',
        'posting_purpose' => 'capital',
        'branch_id' => $ctx['branch']->id,
    ], [
        ['gl_ledger_id' => $cash->id, 'debit_amount' => '10000.00', 'credit_amount' => '0.00'],
        ['gl_ledger_id' => $capital->id, 'debit_amount' => '0.00', 'credit_amount' => '10000.00'],
    ], $ctx['branch']);

    $posting->postManual($ctx['company'], $ctx['owner'], [
        'voucher_type' => AccountingVoucherType::Sales,
        'voucher_date' => '2026-06-15',
        'narration' => 'Freight billed',
        'source_type' => 'test.year_end',
        'source_id' => 'freight',
        'posting_purpose' => 'freight',
        'branch_id' => $ctx['branch']->id,
    ], [
        ['gl_ledger_id' => $cash->id, 'debit_amount' => '5000.00', 'credit_amount' => '0.00'],
        ['gl_ledger_id' => $freight->id, 'debit_amount' => '0.00', 'credit_amount' => '5000.00'],
    ], $ctx['branch']);

    $posting->postManual($ctx['company'], $ctx['owner'], [
        'voucher_type' => AccountingVoucherType::Payment,
        'voucher_date' => '2026-06-15',
        'narration' => 'Diesel paid',
        'source_type' => 'test.year_end',
        'source_id' => 'diesel',
        'posting_purpose' => 'diesel',
        'branch_id' => $ctx['branch']->id,
    ], [
        ['gl_ledger_id' => $diesel->id, 'debit_amount' => '1200.00', 'credit_amount' => '0.00'],
        ['gl_ledger_id' => $cash->id, 'debit_amount' => '0.00', 'credit_amount' => '1200.00'],
    ], $ctx['branch']);

    $from = $period->starts_on->toDateString();
    $to = $period->ends_on->toDateString();
    $before = $workspace->profitAndLoss($ctx['company'], $from, $to);

    expect($before['net_profit'])->toBe('3800.00');

    $closed = $periods->close($period, $ctx['owner'], 'Close financial year');
    $voucherCount = AccountingVoucher::query()->where('company_id', $ctx['company']->id)->count();

    $closedAgain = $periods->close($closed->fresh(), $ctx['owner'], 'Close financial year again');

    $after = app(AccountingWorkspaceService::class)->profitAndLoss($ctx['company'], $from, $to);
    $next = AccountingPeriod::query()
        ->where('company_id', $ctx['company']->id)
        ->where('label', '2027-28')
        ->first();
    $opening = AccountingVoucher::query()
        ->where('company_id', $ctx['company']->id)
        ->where('voucher_type', AccountingVoucherType::Opening)
        ->whereDate('voucher_date', '2027-04-01')
        ->first();
    $trial = app(AccountingWorkspaceService::class)->trialBalance($ctx['company'], '2027-04-01', '2027-04-30');
    $rows = collect($trial)->keyBy('ledger_id');

    expect($closed->status)->toBe(AccountingPeriodStatus::Closed)
        ->and($closedAgain->status)->toBe(AccountingPeriodStatus::Closed)
        ->and(AccountingVoucher::query()->where('company_id', $ctx['company']->id)->count())->toBe($voucherCount)
        ->and($after['net_profit'])->toBe('3800.00')
        ->and($after['total_income'])->toBe('5000.00')
        ->and($after['total_expenses'])->toBe('1200.00')
        ->and($next)->not->toBeNull()
        ->and($next->status)->toBe(AccountingPeriodStatus::Open)
        ->and($next->starts_on->toDateString())->toBe('2027-04-01')
        ->and($opening)->not->toBeNull()
        ->and(AccountingPostingLink::query()->where('company_id', $ctx['company']->id)->where('posting_purpose', YearEndCloseService::PURPOSE_CLOSE)->count())->toBe(1)
        ->and(AccountingPostingLink::query()->where('company_id', $ctx['company']->id)->where('posting_purpose', YearEndCloseService::PURPOSE_OPENING)->count())->toBe(1)
        ->and($rows[$cash->id]['opening_debit'])->toBe('13800.00')
        ->and($rows[$cash->id]['closing_debit'])->toBe('13800.00')
        ->and($rows[$capital->id]['opening_credit'])->toBe('10000.00')
        ->and($rows[$retained->id]['opening_credit'])->toBe('3800.00')
        ->and($rows->has($freight->id))->toBeFalse()
        ->and($rows->has($diesel->id))->toBeFalse();
});
