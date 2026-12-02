<?php

declare(strict_types=1);

use App\Domains\Accounting\AccountingActivationLifecycleService;
use App\Domains\Accounting\AccountingPeriodService;
use App\Domains\Accounting\AccountingReconciliationService;
use App\Domains\Accounting\AccountingWorkspaceService;
use App\Domains\Accounting\CostCentreProvisioningService;
use App\Domains\Accounting\Enums\AccountingPeriodStatus;
use App\Domains\Accounting\Enums\AccountingPostingStatus;
use App\Domains\Accounting\Enums\AccountingVoucherStatus;
use App\Domains\Accounting\Enums\AccountingVoucherType;
use App\Domains\Accounting\Enums\AccountNature;
use App\Domains\Accounting\Exceptions\AccountingDomainException;
use App\Domains\Accounting\VoucherPostingService;
use App\Domains\Accounting\YearEndCloseService;
use App\Models\AccountingPeriod;
use App\Models\AccountingPostingLink;
use App\Models\AccountingVoucher;
use App\Models\AccountingVoucherLine;
use App\Models\CostCentre;
use App\Models\GlLedger;
use App\Models\LorryHire;
use App\Support\Tenant\TenantContextHolder;
use Carbon\CarbonImmutable;
use Database\Seeders\GstRateSeeder;
use Database\Seeders\PaymentModeSeeder;
use Database\Seeders\RbacSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\TdsReferenceRulesSeeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

require_once __DIR__.'/../../Support/BrokerLorryHireHelpers.php';

beforeEach(function (): void {
    TenantContextHolder::clear();
    Cache::flush();
    (new RbacSeeder)->run();
    (new SubscriptionCatalogueSeeder)->run();
    (new TdsReferenceRulesSeeder)->run();
    (new GstRateSeeder)->run();
    (new PaymentModeSeeder)->run();

    $now = CarbonImmutable::parse('2026-06-15 10:00:00', 'Asia/Kolkata');
    CarbonImmutable::setTestNow($now);
    Carbon::setTestNow($now);
});

afterEach(function (): void {
    CarbonImmutable::setTestNow();
    Carbon::setTestNow();
    TenantContextHolder::clear();
});

test('financial reconciliation matrix keeps vouchers, statements, outstanding, advances, cost centres, and year-end carry consistent', function (): void {
    $ctx = brokerWorkspace(['accounting']);
    $workspace = app(AccountingWorkspaceService::class);
    $workspace->bootstrap($ctx['company']);
    app(AccountingActivationLifecycleService::class)->activateCutover(
        $ctx['company']->fresh(),
        $ctx['owner'],
        null,
        $ctx['branch'],
    );

    $centres = app(CostCentreProvisioningService::class);
    $centres->seedForCompany($ctx['company']->fresh());
    $centreCountAfterSeed = CostCentre::query()->where('company_id', $ctx['company']->id)->count();
    $centres->seedForCompany($ctx['company']->fresh());

    expect(CostCentre::query()->where('company_id', $ctx['company']->id)->count())->toBe($centreCountAfterSeed)
        ->and($centreCountAfterSeed)->toBeGreaterThan(0);

    $hire = brokerCreateLorryHire($ctx);
    $date = '2026-06-15';
    $cash = GlLedger::query()->where('company_id', $ctx['company']->id)->where('name', 'Cash')->firstOrFail();
    $receivables = GlLedger::query()->where('company_id', $ctx['company']->id)->where('name', 'Customer Receivables')->firstOrFail();

    app(VoucherPostingService::class)->postManual($ctx['company'], $ctx['member'], [
        'voucher_type' => AccountingVoucherType::Receipt,
        'voucher_date' => $date,
        'narration' => 'Customer paid on account',
        'source_type' => 'manual',
        'source_id' => (string) Str::uuid(),
        'posting_purpose' => 'manual',
        'branch_id' => $ctx['branch']->id,
    ], [
        ['gl_ledger_id' => $cash->id, 'debit_amount' => '1500.00', 'credit_amount' => '0.00'],
        ['gl_ledger_id' => $receivables->id, 'debit_amount' => '0.00', 'credit_amount' => '1500.00'],
    ], $ctx['branch']);

    $centres->seedForCompany($ctx['company']->fresh());

    expect(CostCentre::query()->where('company_id', $ctx['company']->id)->count())->toBeGreaterThan($centreCountAfterSeed)
        ->and(hasDuplicateCostCentreSource($ctx['company']->id))->toBeFalse();

    $hireLink = AccountingPostingLink::query()
        ->where('company_id', $ctx['company']->id)
        ->where('source_type', LorryHire::class)
        ->where('source_id', $hire->id)
        ->where('posting_purpose', 'hire_recognized')
        ->where('status', AccountingPostingStatus::Posted->value)
        ->first();

    expect($hireLink)->not->toBeNull()
        ->and(AccountingPostingLink::query()
            ->where('company_id', $ctx['company']->id)
            ->where('source_type', LorryHire::class)
            ->where('source_id', $hire->id)
            ->where('posting_purpose', 'hire_recognized')
            ->count())->toBe(1);

    $allocatedCentres = AccountingVoucherLine::query()
        ->where('accounting_voucher_id', $hireLink->accounting_voucher_id)
        ->whereNotNull('cost_centre_id')
        ->pluck('cost_centre_id')
        ->unique();

    expect($allocatedCentres)->toHaveCount(1);

    assertPostedVouchersBalance($ctx['company']->id);

    $pnl = $workspace->profitAndLoss($ctx['company'], null, null, $ctx['branch']);
    $glProfit = glIncomeAndExpense($ctx['company']->id, $pnl['from_date'], $pnl['to_date']);

    expect($pnl['total_income'])->toBe($glProfit['income'])
        ->and($pnl['total_expenses'])->toBe($glProfit['expense'])
        ->and($pnl['net_profit'])->toBe(bcsub($pnl['total_income'], $pnl['total_expenses'], 2));

    $trial = $workspace->trialBalance($ctx['company'], $pnl['from_date'], $pnl['to_date'], $ctx['branch']);
    $trialTotals = trialTotals($trial);

    expect($trialTotals['period_debit'])->toBe($trialTotals['period_credit'])
        ->and($trialTotals['closing_debit'])->toBe($trialTotals['closing_credit']);

    $sheet = $workspace->balanceSheet($ctx['company'], $date, $ctx['branch']);

    expect($sheet['balanced'])->toBeTrue()
        ->and($sheet['net_profit'])->toBe($pnl['net_profit'])
        ->and(bcadd($sheet['total_liabilities'], $sheet['total_equity'], 2))->toBe($sheet['total_assets']);

    $cashFlow = $workspace->cashFlow($ctx['company'], $pnl['from_date'], $pnl['to_date'], $ctx['branch']);

    expect(bcsub($cashFlow['receipts'], $cashFlow['payments'], 2))->toBe($cashFlow['net_change'])
        ->and(bcadd($cashFlow['opening_cash'], $cashFlow['net_change'], 2))->toBe($cashFlow['closing_cash']);

    $recon = app(AccountingReconciliationService::class)->reconcile($ctx['company']);
    $byKey = collect($recon['balances'])->keyBy('key');

    expect($byKey['customer_receivables']['reconciled'])->toBeTrue()
        ->and($byKey['customer_receivables']['variance'])->toBe('0.00')
        ->and($byKey['customer_receivables']['operational_amount'])->toBe($byKey['customer_receivables']['gl_amount'])
        ->and($byKey['transporter_payables']['reconciled'])->toBeTrue()
        ->and($byKey['transporter_payables']['variance'])->toBe('0.00')
        ->and($byKey['transporter_payables']['operational_amount'])->toBe($byKey['transporter_payables']['gl_amount'])
        ->and(bccomp(money($byKey['transporter_payables']['gl_amount']), '0.00', 2))->toBe(1)
        ->and($byKey['driver_advances']['reconciled'])->toBeTrue()
        ->and($byKey['driver_advances']['variance'])->toBe('0.00')
        ->and($recon['profitability']['profit_variance'])->toBe('0.00')
        ->and($recon['profitability']['gl_net_profit'])->toBe($pnl['net_profit']);

    $advances = collect($workspace->outstandingControlAccounts($ctx['company'], $date, $ctx['branch']))
        ->firstWhere('ledger_name', 'Customer Advances');
    $payableOutstanding = collect($workspace->outstandingControlAccounts($ctx['company'], $date, $ctx['branch']))
        ->firstWhere('ledger_name', 'Transporter Payables');

    expect($advances)->not->toBeNull()
        ->and($advances['credit'])->toBe('1500.00')
        ->and($advances['debit'])->toBe('0.00')
        ->and($advances['net'])->toBe('1500.00')
        ->and($advances['side'])->toBe('Cr')
        ->and($payableOutstanding)->not->toBeNull()
        ->and($payableOutstanding['net'])->toBe($byKey['transporter_payables']['gl_amount']);

    $period = app(AccountingPeriodService::class)->ensureCurrentFinancialYear(
        $ctx['company'],
        CarbonImmutable::parse($date, 'Asia/Kolkata'),
    );
    $closed = app(AccountingPeriodService::class)->close($period, $ctx['owner'], 'Close financial year for reconciliation matrix');
    $voucherCount = AccountingVoucher::query()->where('company_id', $ctx['company']->id)->count();
    $closedAgain = app(AccountingPeriodService::class)->close($closed->fresh(), $ctx['owner'], 'Close financial year again');

    $reports = app(AccountingWorkspaceService::class);
    $priorProfit = $reports->profitAndLoss($ctx['company'], $period->starts_on->toDateString(), $period->ends_on->toDateString());
    $nextRows = $reports->trialBalance($ctx['company'], '2027-04-01', '2027-04-30');
    $nextTrial = collect($nextRows)->keyBy('ledger_id');
    $nextTotals = trialTotals($nextRows);
    $retained = GlLedger::query()->where('company_id', $ctx['company']->id)->where('name', 'Retained Earnings')->firstOrFail();
    $incomeExpenseIds = GlLedger::query()
        ->where('company_id', $ctx['company']->id)
        ->whereIn('nature', [AccountNature::Income, AccountNature::Expense])
        ->pluck('id');

    expect($closed->status)->toBe(AccountingPeriodStatus::Closed)
        ->and($closedAgain->status)->toBe(AccountingPeriodStatus::Closed)
        ->and(AccountingVoucher::query()->where('company_id', $ctx['company']->id)->count())->toBe($voucherCount)
        ->and(AccountingPostingLink::query()->where('company_id', $ctx['company']->id)->where('posting_purpose', YearEndCloseService::PURPOSE_CLOSE)->count())->toBe(1)
        ->and(AccountingPostingLink::query()->where('company_id', $ctx['company']->id)->where('posting_purpose', YearEndCloseService::PURPOSE_OPENING)->count())->toBe(1)
        ->and($priorProfit['net_profit'])->toBe($pnl['net_profit'])
        ->and($nextTotals['closing_debit'])->toBe($nextTotals['closing_credit'])
        ->and($nextTrial->has($retained->id))->toBeTrue()
        ->and(AccountingPeriod::query()->where('company_id', $ctx['company']->id)->where('label', '2027-28')->where('status', AccountingPeriodStatus::Open)->exists())->toBeTrue();

    foreach ($incomeExpenseIds as $ledgerId) {
        expect($nextTrial->has($ledgerId))->toBeFalse();
    }

    if (bccomp($pnl['net_profit'], '0.00', 2) === 1) {
        expect($nextTrial[$retained->id]['opening_credit'])->toBe($pnl['net_profit'])
            ->and($nextTrial[$retained->id]['opening_debit'])->toBe('0.00');
    } else {
        expect($nextTrial[$retained->id]['opening_debit'])->toBe(bcmul($pnl['net_profit'], '-1', 2))
            ->and($nextTrial[$retained->id]['opening_credit'])->toBe('0.00');
    }

    expect($nextTrial[$cash->id]['opening_debit'])->toBe($cashFlow['closing_cash'])
        ->and($nextTrial[$cash->id]['closing_debit'])->toBe($cashFlow['closing_cash']);

    assertPostedVouchersBalance($ctx['company']->id);

    $capital = GlLedger::query()->where('company_id', $ctx['company']->id)->where('name', 'Capital')->firstOrFail();

    expect(fn () => app(VoucherPostingService::class)->postManual($ctx['company'], $ctx['owner'], [
        'voucher_type' => AccountingVoucherType::Journal,
        'voucher_date' => $date,
        'narration' => 'Backdated capital after close',
        'source_type' => 'test.matrix',
        'source_id' => 'closed-period',
        'posting_purpose' => 'capital',
        'branch_id' => $ctx['branch']->id,
    ], [
        ['gl_ledger_id' => $cash->id, 'debit_amount' => '100.00', 'credit_amount' => '0.00'],
        ['gl_ledger_id' => $capital->id, 'debit_amount' => '0.00', 'credit_amount' => '100.00'],
    ], $ctx['branch']))->toThrow(AccountingDomainException::class, 'Cannot post into a closed accounting period.');
});

function assertPostedVouchersBalance(string $companyId): void
{
    $vouchers = AccountingVoucher::query()
        ->where('company_id', $companyId)
        ->where('status', AccountingVoucherStatus::Posted)
        ->with('lines')
        ->get();

    expect($vouchers)->not->toBeEmpty();

    foreach ($vouchers as $voucher) {
        $debit = '0.00';
        $credit = '0.00';
        foreach ($voucher->lines as $line) {
            $debit = bcadd($debit, number_format((float) $line->debit_amount, 2, '.', ''), 2);
            $credit = bcadd($credit, number_format((float) $line->credit_amount, 2, '.', ''), 2);
        }

        expect(bccomp($debit, $credit, 2))->toBe(0)
            ->and(bccomp($debit, '0.00', 2))->toBe(1)
            ->and(bccomp(number_format((float) $voucher->total_debit, 2, '.', ''), $debit, 2))->toBe(0)
            ->and(bccomp(number_format((float) $voucher->total_credit, 2, '.', ''), $credit, 2))->toBe(0);
    }
}

/**
 * @param  list<array{period_debit: numeric-string, period_credit: numeric-string, closing_debit: numeric-string, closing_credit: numeric-string}>  $rows
 * @return array{period_debit: numeric-string, period_credit: numeric-string, closing_debit: numeric-string, closing_credit: numeric-string}
 */
function trialTotals(array $rows): array
{
    $totals = [
        'period_debit' => '0.00',
        'period_credit' => '0.00',
        'closing_debit' => '0.00',
        'closing_credit' => '0.00',
    ];

    foreach ($rows as $row) {
        $totals['period_debit'] = bcadd($totals['period_debit'], $row['period_debit'], 2);
        $totals['period_credit'] = bcadd($totals['period_credit'], $row['period_credit'], 2);
        $totals['closing_debit'] = bcadd($totals['closing_debit'], $row['closing_debit'], 2);
        $totals['closing_credit'] = bcadd($totals['closing_credit'], $row['closing_credit'], 2);
    }

    return $totals;
}

/**
 * @return array{income: numeric-string, expense: numeric-string}
 */
function glIncomeAndExpense(string $companyId, string $from, string $to): array
{
    $income = '0.00';
    $expense = '0.00';
    $vouchers = AccountingVoucher::query()
        ->where('company_id', $companyId)
        ->where('status', AccountingVoucherStatus::Posted)
        ->whereDate('voucher_date', '>=', $from)
        ->whereDate('voucher_date', '<=', $to)
        ->with('lines.ledger')
        ->get();

    foreach ($vouchers as $voucher) {
        foreach ($voucher->lines as $line) {
            $ledger = $line->ledger;
            if ($ledger === null) {
                continue;
            }

            $debit = money($line->debit_amount);
            $credit = money($line->credit_amount);

            if ($ledger->nature === AccountNature::Income) {
                $income = bcadd($income, bcsub($credit, $debit, 2), 2);
            } elseif ($ledger->nature === AccountNature::Expense) {
                $expense = bcadd($expense, bcsub($debit, $credit, 2), 2);
            }
        }
    }

    return ['income' => $income, 'expense' => $expense];
}

function hasDuplicateCostCentreSource(string $companyId): bool
{
    return CostCentre::query()
        ->where('company_id', $companyId)
        ->whereNotNull('source_id')
        ->selectRaw('source_type, source_id')
        ->groupBy('source_type', 'source_id')
        ->havingRaw('count(*) > 1')
        ->exists();
}

/**
 * @return numeric-string
 */
function money(mixed $value): string
{
    $formatted = number_format((float) $value, 2, '.', '');

    return $formatted;
}
