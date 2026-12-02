<?php

namespace App\Domains\Accounting;

use App\Domains\Accounting\Enums\AccountingPostingStatus;
use App\Domains\Accounting\Enums\AccountingVoucherType;
use App\Domains\Accounting\Enums\AccountNature;
use App\Domains\Accounting\Exceptions\AccountingDomainException;
use App\Models\AccountingPeriod;
use App\Models\AccountingPostingLink;
use App\Models\Company;
use App\Models\GlLedger;
use App\Models\User;
use Carbon\CarbonImmutable;

/**
 * Transfers the year's profit or loss into Retained Earnings and carries
 * balance-sheet balances into the next financial year.
 *
 * The closing journal is dated on the period end. The opening voucher is dated
 * on the next financial-year start so prior-year profit and loss (which ignores
 * the year-end close voucher) stays unchanged. Income and expense accounts are
 * omitted from the opening voucher.
 */
final class YearEndCloseService
{
    public const SOURCE_TYPE = 'accounting.year_end';

    public const PURPOSE_CLOSE = 'year_end_close';

    public const PURPOSE_OPENING = 'year_end_opening';

    public function __construct(
        private readonly AccountingWorkspaceService $workspace = new AccountingWorkspaceService,
        private readonly VoucherPostingService $posting = new VoucherPostingService,
        private readonly SystemLedgerResolver $ledgers = new SystemLedgerResolver,
    ) {}

    public function carryForward(AccountingPeriod $period, User $actor, AccountingPeriodService $periods): void
    {
        $company = Company::query()->findOrFail($period->company_id);
        $from = $period->starts_on->toDateString();
        $to = $period->ends_on->toDateString();
        $closeKey = self::PURPOSE_CLOSE.':'.$period->id;
        $openingKey = self::PURPOSE_OPENING.':'.$period->id;

        $nextDay = CarbonImmutable::parse($to, 'Asia/Kolkata')->addDay();
        $periods->ensureCurrentFinancialYear($company, $nextDay);

        if ($this->alreadyPosted($company, $closeKey, self::PURPOSE_CLOSE)
            && $this->alreadyPosted($company, $openingKey, self::PURPOSE_OPENING)) {
            return;
        }

        $retained = $this->ledgers->requireByName($company, 'Retained Earnings');
        $pnl = $this->workspace->profitAndLoss($company, $from, $to);
        $journalLines = $this->closingLines($company, $from, $to, $retained, $pnl['net_profit']);
        $openingLines = $this->openingLines($company, $from, $to, $retained, $pnl['net_profit']);

        if (! $this->alreadyPosted($company, $closeKey, self::PURPOSE_CLOSE) && count($journalLines) >= 2) {
            $this->posting->postManual(
                company: $company,
                actor: $actor,
                header: [
                    'voucher_type' => AccountingVoucherType::Journal,
                    'voucher_date' => $to,
                    'narration' => 'Year-end close '.$period->label,
                    'branch_id' => null,
                    'source_type' => self::SOURCE_TYPE,
                    'source_id' => $closeKey,
                    'posting_purpose' => self::PURPOSE_CLOSE,
                ],
                lines: $journalLines,
            );
        }

        if (! $this->alreadyPosted($company, $openingKey, self::PURPOSE_OPENING) && count($openingLines) >= 2) {
            $this->posting->postManual(
                company: $company,
                actor: $actor,
                header: [
                    'voucher_type' => AccountingVoucherType::Opening,
                    'voucher_date' => $nextDay->toDateString(),
                    'narration' => 'Opening balances carried from '.$period->label,
                    'branch_id' => null,
                    'source_type' => self::SOURCE_TYPE,
                    'source_id' => $openingKey,
                    'posting_purpose' => self::PURPOSE_OPENING,
                ],
                lines: $openingLines,
            );
        }
    }

    /**
     * @return list<array{gl_ledger_id: string, debit_amount: numeric-string, credit_amount: numeric-string, narration: string}>
     */
    private function closingLines(Company $company, string $from, string $to, GlLedger $retained, string $netProfit): array
    {
        $netProfit = $this->money($netProfit);
        if (bccomp($netProfit, '0.00', 2) === 0 && ! $this->hasIncomeOrExpenseBalance($company, $from, $to)) {
            return [];
        }

        $lines = [];
        foreach ($this->ledgersFor($company) as $ledger) {
            if (! in_array($ledger->nature, [AccountNature::Income, AccountNature::Expense], true)) {
                continue;
            }
            if ($ledger->id === $retained->id) {
                continue;
            }

            $statement = $this->workspace->ledgerStatement($company, $ledger, $from, $to);
            $netDebit = bcsub($this->money($statement['closing_debit']), $this->money($statement['closing_credit']), 2);
            if (bccomp($netDebit, '0.00', 2) === 0) {
                continue;
            }

            $amount = $this->abs($netDebit);
            if (bccomp($netDebit, '0.00', 2) === 1) {
                $lines[] = $this->line($ledger->id, '0.00', $amount, 'Close '.$ledger->name);
            } else {
                $lines[] = $this->line($ledger->id, $amount, '0.00', 'Close '.$ledger->name);
            }
        }

        if ($lines === []) {
            return [];
        }

        $debit = '0.00';
        $credit = '0.00';
        foreach ($lines as $line) {
            $debit = bcadd($debit, $line['debit_amount'], 2);
            $credit = bcadd($credit, $line['credit_amount'], 2);
        }

        $imbalance = bcsub($credit, $debit, 2);
        if (bccomp($imbalance, '0.00', 2) === 1) {
            $lines[] = $this->line($retained->id, $imbalance, '0.00', 'Transfer loss to Retained Earnings');
        } elseif (bccomp($imbalance, '0.00', 2) === -1) {
            $lines[] = $this->line($retained->id, '0.00', $this->abs($imbalance), 'Transfer profit to Retained Earnings');
        }

        if (count($lines) < 2) {
            return [];
        }

        return $lines;
    }

    /**
     * Balance sheet snapshot after the profit transfer. Income and expense are not carried forward.
     *
     * @return list<array{gl_ledger_id: string, debit_amount: numeric-string, credit_amount: numeric-string, narration: string}>
     */
    private function openingLines(Company $company, string $from, string $to, GlLedger $retained, string $netProfit): array
    {
        $netProfit = $this->money($netProfit);
        $nets = [];

        foreach ($this->ledgersFor($company) as $ledger) {
            if (! in_array($ledger->nature, [AccountNature::Asset, AccountNature::Liability, AccountNature::Equity], true)) {
                continue;
            }

            $statement = $this->workspace->ledgerStatement($company, $ledger, $from, $to);
            $netDebit = bcsub($this->money($statement['closing_debit']), $this->money($statement['closing_credit']), 2);
            if (bccomp($netDebit, '0.00', 2) === 0) {
                continue;
            }

            $nets[$ledger->id] = $this->money($netDebit);
        }

        $retainedNet = bcsub($this->money($nets[$retained->id] ?? '0.00'), $netProfit, 2);
        if (bccomp($retainedNet, '0.00', 2) === 0) {
            unset($nets[$retained->id]);
        } else {
            $nets[$retained->id] = $this->money($retainedNet);
        }

        $lines = [];
        foreach ($nets as $ledgerId => $netDebit) {
            $net = $this->money($netDebit);
            $amount = $this->abs($net);
            if (bccomp($net, '0.00', 2) === 1) {
                $lines[] = $this->line($ledgerId, $amount, '0.00', 'Opening balance');
            } else {
                $lines[] = $this->line($ledgerId, '0.00', $amount, 'Opening balance');
            }
        }

        if (count($lines) < 2) {
            return [];
        }

        $debit = '0.00';
        $credit = '0.00';
        foreach ($lines as $line) {
            $debit = bcadd($debit, $line['debit_amount'], 2);
            $credit = bcadd($credit, $line['credit_amount'], 2);
        }

        if (bccomp($debit, $credit, 2) !== 0) {
            throw new AccountingDomainException('Year-end opening balances do not balance.');
        }

        return $lines;
    }

    private function hasIncomeOrExpenseBalance(Company $company, string $from, string $to): bool
    {
        foreach ($this->ledgersFor($company) as $ledger) {
            if (! in_array($ledger->nature, [AccountNature::Income, AccountNature::Expense], true)) {
                continue;
            }

            $statement = $this->workspace->ledgerStatement($company, $ledger, $from, $to);
            if (bccomp($statement['closing_debit'], $statement['closing_credit'], 2) !== 0) {
                return true;
            }
        }

        return false;
    }

    /**
     * @return list<GlLedger>
     */
    private function ledgersFor(Company $company): array
    {
        return array_values(GlLedger::query()
            ->where('company_id', $company->id)
            ->whereNull('deleted_at')
            ->orderBy('name')
            ->get()
            ->all());
    }

    /**
     * @param  numeric-string  $debit
     * @param  numeric-string  $credit
     * @return array{gl_ledger_id: string, debit_amount: numeric-string, credit_amount: numeric-string, narration: string}
     */
    private function line(string $ledgerId, string $debit, string $credit, string $narration): array
    {
        return [
            'gl_ledger_id' => $ledgerId,
            'debit_amount' => $debit,
            'credit_amount' => $credit,
            'narration' => $narration,
        ];
    }

    /**
     * @param  numeric-string  $amount
     * @return numeric-string
     */
    private function abs(string $amount): string
    {
        return bccomp($amount, '0.00', 2) < 0 ? bcmul($amount, '-1', 2) : $amount;
    }

    /**
     * @return numeric-string
     */
    private function money(mixed $value): string
    {
        if (! is_numeric($value)) {
            return '0.00';
        }

        return number_format((float) $value, 2, '.', '');
    }

    private function alreadyPosted(Company $company, string $sourceId, string $purpose): bool
    {
        return AccountingPostingLink::query()
            ->where('company_id', $company->id)
            ->where('source_type', self::SOURCE_TYPE)
            ->where('source_id', $sourceId)
            ->where('posting_purpose', $purpose)
            ->where('status', AccountingPostingStatus::Posted->value)
            ->exists();
    }
}
