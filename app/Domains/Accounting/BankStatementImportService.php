<?php

namespace App\Domains\Accounting;

use App\Domains\Accounting\Enums\AccountingVoucherStatus;
use App\Domains\Accounting\Exceptions\AccountingDomainException;
use App\Models\AccountingVoucherLine;
use App\Models\BankStatementImport;
use App\Models\BankStatementLine;
use App\Models\Branch;
use App\Models\Company;
use App\Models\GlLedger;
use App\Models\User;
use App\Support\Audit\AuditAction;
use App\Support\Audit\AuditedTransaction;
use App\Support\Audit\AuditWriter;
use App\Support\Tenant\TenantContext;
use App\Support\Tenant\TenantContextHolder;
use Carbon\CarbonImmutable;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

final class BankStatementImportService
{
    public function __construct(
        private readonly AuditedTransaction $audited = new AuditedTransaction,
        private readonly AuditWriter $audit = new AuditWriter,
        private readonly AccountingWorkspaceService $workspace = new AccountingWorkspaceService,
    ) {}

    /**
     * @return array{import: BankStatementImport, matched: int, unmatched: int}
     */
    public function importCsv(
        Company $company,
        GlLedger $ledger,
        UploadedFile $file,
        User $actor,
        ?Branch $branch = null,
    ): array {
        if ($ledger->company_id !== $company->id) {
            throw new AccountingDomainException('Bank ledger does not belong to this company.');
        }

        $contents = (string) file_get_contents($file->getRealPath() ?: '');
        if (trim($contents) === '') {
            throw ValidationException::withMessages(['statement' => 'The bank statement file is empty.']);
        }

        $hash = hash('sha256', $contents);
        $duplicate = BankStatementImport::query()
            ->where('company_id', $company->id)
            ->where('gl_ledger_id', $ledger->id)
            ->where('content_hash', $hash)
            ->whereNull('deleted_at')
            ->exists();
        if ($duplicate) {
            throw ValidationException::withMessages([
                'statement' => 'This bank statement was already imported for the selected ledger.',
            ]);
        }

        $rows = $this->parseCsv($contents);
        if ($rows === []) {
            throw ValidationException::withMessages([
                'statement' => 'No usable bank statement rows were found. Expected date, narration/reference, debit, credit columns.',
            ]);
        }

        return $this->audited->run(function () use ($company, $ledger, $file, $actor, $branch, $hash, $rows): array {
            $previous = TenantContextHolder::get();
            TenantContextHolder::inject(new TenantContext(
                companyId: $company->id,
                branchId: $branch?->id,
                ownerId: (string) $company->owner_user_id,
                isInternal: false,
                isOwnerScope: true,
            ));

            try {
                $import = BankStatementImport::query()->create([
                    'id' => (string) Str::uuid(),
                    'company_id' => $company->id,
                    'branch_id' => $branch?->id,
                    'gl_ledger_id' => $ledger->id,
                    'original_filename' => $file->getClientOriginalName() ?: 'statement.csv',
                    'content_hash' => $hash,
                    'row_count' => count($rows),
                    'imported_by_user_id' => $actor->id,
                    'imported_at' => now(),
                ]);

                $matched = 0;
                $unmatched = 0;

                foreach ($rows as $row) {
                    $line = BankStatementLine::query()->create([
                        'id' => (string) Str::uuid(),
                        'company_id' => $company->id,
                        'bank_statement_import_id' => $import->id,
                        'gl_ledger_id' => $ledger->id,
                        'txn_date' => $row['txn_date'],
                        'value_date' => $row['value_date'],
                        'narration' => $row['narration'],
                        'reference' => $row['reference'],
                        'debit_amount' => $row['debit_amount'],
                        'credit_amount' => $row['credit_amount'],
                        'balance_amount' => $row['balance_amount'],
                        'match_status' => 'unmatched',
                    ]);

                    $candidate = $this->findMatch($company, $ledger, $line, $branch);
                    if ($candidate !== null) {
                        $this->workspace->clearReconciliationLine(
                            $company,
                            $candidate,
                            $line->txn_date->toDateString(),
                            $actor,
                        );
                        $line->forceFill([
                            'matched_voucher_line_id' => $candidate->id,
                            'match_status' => 'matched',
                            'matched_at' => now(),
                        ])->save();
                        $matched++;
                    } else {
                        $unmatched++;
                    }
                }

                $this->audit->write(
                    AuditAction::Created,
                    BankStatementImport::class,
                    $import->id,
                    remark: 'Import bank statement '.$import->original_filename,
                    before: null,
                    after: [
                        'gl_ledger_id' => $ledger->id,
                        'row_count' => $import->row_count,
                        'matched' => $matched,
                        'unmatched' => $unmatched,
                    ],
                );

                return [
                    'import' => $import->fresh() ?? $import,
                    'matched' => $matched,
                    'unmatched' => $unmatched,
                ];
            } finally {
                if ($previous === null) {
                    TenantContextHolder::clear();
                } else {
                    TenantContextHolder::inject($previous);
                }
            }
        });
    }

    /**
     * @return list<array{
     *     id: string,
     *     txn_date: string,
     *     narration: string|null,
     *     reference: string|null,
     *     debit_amount: string,
     *     credit_amount: string,
     *     match_status: string,
     *     matched_voucher_line_id: string|null
     * }>
     */
    public function recentLines(Company $company, GlLedger $ledger, int $limit = 50): array
    {
        return array_values(BankStatementLine::query()
            ->where('company_id', $company->id)
            ->where('gl_ledger_id', $ledger->id)
            ->whereNull('deleted_at')
            ->orderByDesc('txn_date')
            ->orderByDesc('created_at')
            ->limit($limit)
            ->get()
            ->map(fn (BankStatementLine $line): array => [
                'id' => $line->id,
                'txn_date' => $line->txn_date->toDateString(),
                'narration' => $line->narration,
                'reference' => $line->reference,
                'debit_amount' => number_format((float) $line->debit_amount, 2, '.', ''),
                'credit_amount' => number_format((float) $line->credit_amount, 2, '.', ''),
                'match_status' => $line->match_status,
                'matched_voucher_line_id' => $line->matched_voucher_line_id,
            ])
            ->all());
    }

    /**
     * @return list<array{
     *     txn_date: string,
     *     value_date: string|null,
     *     narration: string|null,
     *     reference: string|null,
     *     debit_amount: string,
     *     credit_amount: string,
     *     balance_amount: string|null
     * }>
     */
    private function parseCsv(string $contents): array
    {
        $lines = preg_split("/\r\n|\n|\r/", $contents) ?: [];
        $lines = array_values(array_filter($lines, fn (string $line): bool => trim($line) !== ''));
        if ($lines === []) {
            return [];
        }

        $header = str_getcsv(array_shift($lines));
        $map = $this->headerMap($header);
        if (! isset($map['date']) || (! isset($map['debit']) && ! isset($map['credit']) && ! isset($map['amount']))) {
            return [];
        }

        $rows = [];
        foreach ($lines as $raw) {
            $cols = str_getcsv($raw);
            $dateRaw = trim((string) ($cols[$map['date']] ?? ''));
            if ($dateRaw === '') {
                continue;
            }

            try {
                $txnDate = CarbonImmutable::parse($dateRaw, 'Asia/Kolkata')->toDateString();
            } catch (\Throwable) {
                continue;
            }

            $debit = $this->money($cols[$map['debit'] ?? -1] ?? null);
            $credit = $this->money($cols[$map['credit'] ?? -1] ?? null);
            if (isset($map['amount']) && $debit === '0.00' && $credit === '0.00') {
                $amount = $this->signedMoney($cols[$map['amount']] ?? null);
                if (bccomp($amount, '0', 2) === 1) {
                    $credit = $amount;
                } elseif (bccomp($amount, '0', 2) === -1) {
                    $debit = bcmul($amount, '-1', 2);
                }
            }

            if ($debit === '0.00' && $credit === '0.00') {
                continue;
            }

            $narration = isset($map['narration']) ? trim((string) ($cols[$map['narration']] ?? '')) : null;
            $reference = isset($map['reference']) ? trim((string) ($cols[$map['reference']] ?? '')) : null;
            $valueDate = isset($map['value_date']) ? trim((string) ($cols[$map['value_date']] ?? '')) : null;
            $balance = isset($map['balance']) ? $this->money($cols[$map['balance']] ?? null) : null;

            $rows[] = [
                'txn_date' => $txnDate,
                'value_date' => $valueDate !== '' ? $valueDate : null,
                'narration' => $narration !== '' ? $narration : null,
                'reference' => $reference !== '' ? $reference : null,
                'debit_amount' => $debit,
                'credit_amount' => $credit,
                'balance_amount' => $balance,
            ];
        }

        return $rows;
    }

    /**
     * @param  list<string|null>  $header
     * @return array<string, int>
     */
    private function headerMap(array $header): array
    {
        $map = [];
        foreach ($header as $index => $label) {
            $key = Str::of((string) $label)->lower()->replace([' ', '-', '/'], '_')->toString();
            if (in_array($key, ['date', 'txn_date', 'transaction_date', 'value_date', 'posted_date'], true) && ! isset($map['date'])) {
                $map['date'] = $index;
            }
            if (in_array($key, ['value_date', 'value'], true)) {
                $map['value_date'] = $index;
            }
            if (in_array($key, ['narration', 'description', 'particulars', 'details'], true)) {
                $map['narration'] = $index;
            }
            if (in_array($key, ['reference', 'ref', 'cheque_no', 'chq_no', 'utr', 'transaction_id'], true)) {
                $map['reference'] = $index;
            }
            if (in_array($key, ['debit', 'withdrawal', 'dr', 'debit_amount'], true)) {
                $map['debit'] = $index;
            }
            if (in_array($key, ['credit', 'deposit', 'cr', 'credit_amount'], true)) {
                $map['credit'] = $index;
            }
            if (in_array($key, ['amount', 'txn_amount'], true)) {
                $map['amount'] = $index;
            }
            if (in_array($key, ['balance', 'closing_balance', 'running_balance'], true)) {
                $map['balance'] = $index;
            }
        }

        return $map;
    }

    /**
     * @return numeric-string
     */
    private function money(mixed $value): string
    {
        if ($value === null || trim((string) $value) === '') {
            return '0.00';
        }

        $normalized = preg_replace('/[^0-9.\-]/', '', (string) $value) ?? '0';

        return number_format((float) $normalized, 2, '.', '');
    }

    /**
     * @return numeric-string
     */
    private function signedMoney(mixed $value): string
    {
        return $this->money($value);
    }

    private function findMatch(
        Company $company,
        GlLedger $ledger,
        BankStatementLine $statementLine,
        ?Branch $branch,
    ): ?AccountingVoucherLine {
        $debit = number_format((float) $statementLine->debit_amount, 2, '.', '');
        $credit = number_format((float) $statementLine->credit_amount, 2, '.', '');
        $txnDate = $statementLine->txn_date->toDateString();
        $from = CarbonImmutable::parse($txnDate, 'Asia/Kolkata')->subDays(3)->toDateString();
        $to = CarbonImmutable::parse($txnDate, 'Asia/Kolkata')->addDays(3)->toDateString();

        $query = AccountingVoucherLine::query()
            ->join('accounting_vouchers', 'accounting_vouchers.id', '=', 'accounting_voucher_lines.accounting_voucher_id')
            ->where('accounting_voucher_lines.company_id', $company->id)
            ->where('accounting_voucher_lines.gl_ledger_id', $ledger->id)
            ->where('accounting_vouchers.status', AccountingVoucherStatus::Posted->value)
            ->whereNull('accounting_vouchers.deleted_at')
            ->whereNull('accounting_voucher_lines.reconciliation_date')
            ->whereDate('accounting_vouchers.voucher_date', '>=', $from)
            ->whereDate('accounting_vouchers.voucher_date', '<=', $to)
            ->where('accounting_voucher_lines.debit_amount', $debit)
            ->where('accounting_voucher_lines.credit_amount', $credit)
            ->select('accounting_voucher_lines.*')
            ->orderBy('accounting_vouchers.voucher_date');

        if ($branch !== null) {
            $query->where(function ($inner) use ($branch): void {
                $inner->where('accounting_vouchers.branch_id', $branch->id)
                    ->orWhereNull('accounting_vouchers.branch_id');
            });
        }

        $reference = trim((string) ($statementLine->reference ?? ''));
        if ($reference !== '') {
            $withRef = (clone $query)
                ->where(function ($inner) use ($reference): void {
                    $inner->where('accounting_vouchers.voucher_number', $reference)
                        ->orWhere('accounting_voucher_lines.narration', 'like', '%'.$reference.'%')
                        ->orWhere('accounting_vouchers.narration', 'like', '%'.$reference.'%');
                })
                ->first();
            if ($withRef !== null) {
                return $withRef;
            }
        }

        $matches = $query->get();
        if ($matches->count() === 1) {
            return $matches->first();
        }

        return null;
    }
}
