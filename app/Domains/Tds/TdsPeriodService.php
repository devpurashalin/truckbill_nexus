<?php

namespace App\Domains\Tds;

use App\Domains\Tds\Enums\TdsPeriodStatus;
use App\Models\Company;
use App\Models\CompanyTdsPeriod;
use App\Models\LorryHire;
use App\Models\User;
use App\Support\Audit\AuditAction;
use App\Support\Audit\AuditedTransaction;
use App\Support\Audit\AuditWriter;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Company TDS period open / lock / submit lifecycle.
 * Locking day comes from Company.tds_submission_day (combined locking/submission configuration).
 */
final class TdsPeriodService
{
    private const DEFAULT_SUBMISSION_DAY = 3;

    public function __construct(
        private readonly AuditedTransaction $auditedTransaction = new AuditedTransaction,
        private readonly AuditWriter $audit = new AuditWriter,
    ) {}

    public function submissionDay(Company $company): int
    {
        $day = (int) ($company->tds_submission_day ?? self::DEFAULT_SUBMISSION_DAY);

        return max(1, min(28, $day > 0 ? $day : self::DEFAULT_SUBMISSION_DAY));
    }

    /**
     * Ensure the calendar month for $asOf exists and auto-lock when the company locking day has passed.
     */
    public function ensurePeriod(Company $company, ?CarbonImmutable $asOf = null, ?User $actor = null): CompanyTdsPeriod
    {
        $asOf ??= CarbonImmutable::now($this->timezone($company));
        $asOf = $asOf->setTimezone($this->timezone($company));

        $period = $this->findOrCreate($company, $asOf->year, $asOf->month, $actor);
        $this->autoLockIfDue($company, $period, $actor);

        return $period->fresh() ?? $period;
    }

    /**
     * @return Collection<int, CompanyTdsPeriod>
     */
    public function listForCompany(Company $company, ?string $financialYear = null): Collection
    {
        $query = CompanyTdsPeriod::query()
            ->where('company_id', $company->id)
            ->whereNull('deleted_at')
            ->orderByDesc('period_year')
            ->orderByDesc('period_month');

        if (filled($financialYear)) {
            $query->where('financial_year', $financialYear);
        }

        return $query->get();
    }

    public function refreshTotals(CompanyTdsPeriod $period): CompanyTdsPeriod
    {
        $company = Company::query()->findOrFail($period->company_id);
        $deducted = $this->sumDeductedForPeriod($company, $period);
        $adjustments = number_format((float) $period->total_adjustments, 2, '.', '');
        $payable = bcadd($deducted, $adjustments, 2);
        $submitted = number_format((float) $period->tds_submitted, 2, '.', '');
        $pending = bcsub($payable, $submitted, 2);
        if (bccomp($pending, '0', 2) === -1) {
            $pending = '0.00';
        }

        $period->forceFill([
            'total_deducted' => $deducted,
            'tds_payable' => $payable,
            'pending_liability' => $pending,
        ])->save();

        return $period->fresh() ?? $period;
    }

    /**
     * @param  array{remark?: string|null}  $payload
     */
    public function lock(CompanyTdsPeriod $period, User $actor, array $payload = []): CompanyTdsPeriod
    {
        return $this->auditedTransaction->run(function () use ($period, $actor, $payload): CompanyTdsPeriod {
            $locked = CompanyTdsPeriod::query()->whereKey($period->id)->lockForUpdate()->firstOrFail();
            if ($locked->status !== TdsPeriodStatus::Open) {
                throw ValidationException::withMessages([
                    'status' => 'Only open TDS periods can be locked.',
                ]);
            }

            $before = $locked->toArray();
            $locked = $this->refreshTotals($locked);
            $locked->forceFill([
                'status' => TdsPeriodStatus::Locked,
                'locked_at' => CarbonImmutable::now('UTC'),
                'locked_by_user_id' => $actor->id,
                'remarks' => filled($payload['remark'] ?? null) ? trim((string) $payload['remark']) : $locked->remarks,
            ])->save();

            $this->audit->write(
                AuditAction::Updated,
                CompanyTdsPeriod::class,
                $locked->id,
                remark: 'Lock TDS period '.$locked->financial_year.' '.$locked->period_month.'/'.$locked->period_year,
                before: $before,
                after: $locked->fresh()?->toArray(),
            );

            return $locked->fresh() ?? $locked;
        });
    }

    /**
     * @param  array{
     *     submission_date?: string|null,
     *     challan_reference?: string|null,
     *     tds_submitted?: numeric-string|float|int|null,
     *     remark?: string|null
     * }  $payload
     */
    public function submit(CompanyTdsPeriod $period, User $actor, array $payload): CompanyTdsPeriod
    {
        return $this->auditedTransaction->run(function () use ($period, $actor, $payload): CompanyTdsPeriod {
            $locked = CompanyTdsPeriod::query()->whereKey($period->id)->lockForUpdate()->firstOrFail();
            if ($locked->status === TdsPeriodStatus::Open) {
                $locked = $this->lock($locked, $actor, ['remark' => $payload['remark'] ?? 'Auto-locked on submission.']);
                $locked = CompanyTdsPeriod::query()->whereKey($locked->id)->lockForUpdate()->firstOrFail();
            }

            if ($locked->status === TdsPeriodStatus::Submitted) {
                throw ValidationException::withMessages([
                    'status' => 'This TDS period is already submitted.',
                ]);
            }

            $submittedAmount = number_format((float) ($payload['tds_submitted'] ?? $locked->tds_payable), 2, '.', '');
            if (bccomp($submittedAmount, '0', 2) === -1) {
                throw ValidationException::withMessages([
                    'tds_submitted' => 'Submitted TDS cannot be negative.',
                ]);
            }

            $submissionDate = filled($payload['submission_date'] ?? null)
                ? CarbonImmutable::parse((string) $payload['submission_date'], $this->timezone(Company::query()->findOrFail($locked->company_id)))->toDateString()
                : CarbonImmutable::now($this->timezone(Company::query()->findOrFail($locked->company_id)))->toDateString();

            $before = $locked->toArray();
            $payable = number_format((float) $locked->tds_payable, 2, '.', '');
            $pending = bcsub($payable, $submittedAmount, 2);
            if (bccomp($pending, '0', 2) === -1) {
                $pending = '0.00';
            }

            $locked->forceFill([
                'status' => TdsPeriodStatus::Submitted,
                'tds_submitted' => $submittedAmount,
                'pending_liability' => $pending,
                'submission_date' => $submissionDate,
                'challan_reference' => filled($payload['challan_reference'] ?? null)
                    ? trim((string) $payload['challan_reference'])
                    : null,
                'remarks' => filled($payload['remark'] ?? null) ? trim((string) $payload['remark']) : $locked->remarks,
                'submitted_at' => CarbonImmutable::now('UTC'),
                'submitted_by_user_id' => $actor->id,
            ])->save();

            $this->audit->write(
                AuditAction::Updated,
                CompanyTdsPeriod::class,
                $locked->id,
                remark: 'Submit TDS period '.$locked->financial_year.' '.$locked->period_month.'/'.$locked->period_year,
                before: $before,
                after: $locked->fresh()?->toArray(),
            );

            return $locked->fresh() ?? $locked;
        });
    }

    /**
     * Authorized reopen of a locked (not submitted) period with mandatory remark.
     *
     * @param  array{remark: string}  $payload
     */
    public function reopen(CompanyTdsPeriod $period, User $actor, array $payload): CompanyTdsPeriod
    {
        $remark = trim((string) ($payload['remark'] ?? ''));
        if ($remark === '') {
            throw ValidationException::withMessages([
                'remark' => 'Enter an audit remark to reopen this TDS period.',
            ]);
        }

        return $this->auditedTransaction->run(function () use ($period, $remark): CompanyTdsPeriod {
            $locked = CompanyTdsPeriod::query()->whereKey($period->id)->lockForUpdate()->firstOrFail();
            if ($locked->status !== TdsPeriodStatus::Locked) {
                throw ValidationException::withMessages([
                    'status' => 'Only locked TDS periods can be reopened.',
                ]);
            }

            $before = $locked->toArray();
            $locked->forceFill([
                'status' => TdsPeriodStatus::Open,
                'locked_at' => null,
                'locked_by_user_id' => null,
                'remarks' => $remark,
            ])->save();

            $this->audit->write(
                AuditAction::Updated,
                CompanyTdsPeriod::class,
                $locked->id,
                remark: 'Reopen TDS period: '.$remark,
                before: $before,
                after: $locked->fresh()?->toArray(),
            );

            return $locked->fresh() ?? $locked;
        });
    }

    public function assertOpenForMutation(Company $company, CarbonImmutable|string $businessDate): void
    {
        $day = $businessDate instanceof CarbonImmutable
            ? $businessDate
            : CarbonImmutable::parse($businessDate, $this->timezone($company));
        $period = $this->ensurePeriod($company, $day);

        if ($period->status !== TdsPeriodStatus::Open) {
            throw ValidationException::withMessages([
                'tds_period' => 'TDS period '.$period->period_month.'/'.$period->period_year
                    .' is '.$period->status->label().'. Unauthorized changes affecting finalized TDS liability are blocked.',
            ]);
        }
    }

    private function findOrCreate(Company $company, int $year, int $month, ?User $actor): CompanyTdsPeriod
    {
        $existing = CompanyTdsPeriod::query()
            ->where('company_id', $company->id)
            ->where('period_year', $year)
            ->where('period_month', $month)
            ->whereNull('deleted_at')
            ->first();

        if ($existing !== null) {
            return $existing;
        }

        $timezone = $this->timezone($company);
        $start = CarbonImmutable::create($year, $month, 1, 0, 0, 0, $timezone)->startOfDay();
        $end = $start->endOfMonth()->startOfDay();
        $submissionDay = $this->submissionDay($company);
        $lockMonth = $start->addMonthNoOverflow();
        $locksOn = $lockMonth->day(min($submissionDay, $lockMonth->daysInMonth))->startOfDay();

        return CompanyTdsPeriod::query()->create([
            'id' => (string) Str::uuid(),
            'company_id' => $company->id,
            'financial_year' => $this->financialYearLabel($start),
            'period_year' => $year,
            'period_month' => $month,
            'period_starts_on' => $start->toDateString(),
            'period_ends_on' => $end->toDateString(),
            'locks_on' => $locksOn->toDateString(),
            'status' => TdsPeriodStatus::Open,
            'created_by_user_id' => $actor?->id,
        ]);
    }

    private function autoLockIfDue(Company $company, CompanyTdsPeriod $period, ?User $actor): void
    {
        if ($period->status !== TdsPeriodStatus::Open) {
            return;
        }

        $now = CarbonImmutable::now($this->timezone($company))->startOfDay();
        $locksOn = CarbonImmutable::parse($period->locks_on->format('Y-m-d'), $this->timezone($company))->startOfDay();
        if ($now->lessThan($locksOn)) {
            return;
        }

        if ($actor === null) {
            $period->forceFill([
                'status' => TdsPeriodStatus::Locked,
                'locked_at' => CarbonImmutable::now('UTC'),
            ])->save();
            $this->refreshTotals($period);

            return;
        }

        $this->lock($period, $actor, ['remark' => 'Auto-locked on company TDS locking day.']);
    }

    /**
     * @return numeric-string
     */
    private function sumDeductedForPeriod(Company $company, CompanyTdsPeriod $period): string
    {
        $start = $period->period_starts_on->format('Y-m-d');
        $end = $period->period_ends_on->format('Y-m-d');

        $total = LorryHire::query()
            ->where('company_id', $company->id)
            ->whereNull('deleted_at')
            ->whereHas('lorryReceipt', function ($query) use ($start, $end): void {
                $query->whereDate('lr_date', '>=', $start)
                    ->whereDate('lr_date', '<=', $end);
            })
            ->sum('tds_amount');

        return number_format((float) $total, 2, '.', '');
    }

    private function financialYearLabel(CarbonImmutable $date): string
    {
        $year = $date->month >= 4 ? $date->year : $date->year - 1;

        return sprintf('%d-%02d', $year, ($year + 1) % 100);
    }

    private function timezone(Company $company): string
    {
        $timezone = $company->timezone ?? null;

        return is_string($timezone) && $timezone !== '' ? $timezone : 'Asia/Kolkata';
    }
}
