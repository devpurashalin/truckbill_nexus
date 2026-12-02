<?php

declare(strict_types=1);

namespace App\Domains\Accounting\Tally\Presenters;

use App\Domains\Accounting\AccountingWorkspaceService;
use App\Domains\Accounting\Tally\OfficeOpenXmlSpreadsheetWriter;
use App\Domains\Accounting\Tally\TallyNameMapper;
use App\Domains\Accounting\Tally\TallyPrimeTemplates;
use App\Domains\Accounting\Tally\TallySpreadsheetSanitizer;
use App\Models\Branch;
use App\Models\Company;
use App\Models\CompanyTallyExportSetting;
use App\Models\GlLedger;

final class TallyLedgerExportPresenter
{
    public function __construct(
        private readonly TallyNameMapper $mapper,
        private readonly AccountingWorkspaceService $workspace,
    ) {}

    /**
     * @return array{binary: string, count: int}
     */
    public function build(
        Company $company,
        ?Branch $branch,
        ?CompanyTallyExportSetting $settings,
        ?string $fromDate,
        bool $includeOpeningBalances,
    ): array {
        $this->workspace->bootstrap($company);

        $ledgers = GlLedger::query()
            ->where('company_id', $company->id)
            ->whereNull('deleted_at')
            ->where('is_active', true)
            ->with(['accountGroup', 'party', 'bankCashAccount'])
            ->orderBy('name')
            ->get();

        $rows = [];
        foreach ($ledgers as $ledger) {
            $openingDebit = '0.00';
            $openingCredit = '0.00';
            if ($includeOpeningBalances && $fromDate !== null) {
                $statement = $this->workspace->ledgerStatement($company, $ledger, null, $fromDate, $branch);
                $openingDebit = $statement['opening_debit'];
                $openingCredit = $statement['opening_credit'];
            }

            $openingAmount = TallySpreadsheetSanitizer::money(
                bccomp($openingDebit, $openingCredit, 2) >= 0
                    ? bcsub($openingDebit, $openingCredit, 2)
                    : bcsub($openingCredit, $openingDebit, 2),
            );
            $openingDrCr = bccomp($openingDebit, $openingCredit, 2) >= 0 ? 'Dr' : 'Cr';
            if ($openingAmount === 0.0) {
                $openingDrCr = '';
            }

            $party = $ledger->party;
            $maintainBillWise = $party !== null ? 'Yes' : 'No';

            $rows[] = [
                $this->mapper->ledgerName($ledger, $settings),
                $ledger->accountGroup !== null
                    ? $this->mapper->groupName($ledger->accountGroup, $settings)
                    : '',
                $openingAmount > 0 ? $openingAmount : '',
                $openingAmount > 0 ? $openingDrCr : '',
                $maintainBillWise,
                '',
                $party?->name ?? $ledger->name,
                $party?->address ?? '',
                $party?->state ?? '',
                'India',
                '',
                $party?->pan ?? '',
                $party?->is_gst_applicable ? 'Regular' : '',
                $party?->gstin ?? '',
                $party?->contact_number ?? '',
                '',
                '',
                $ledger->bankCashAccount?->ifsc ?? '',
                $ledger->bankCashAccount?->bank_name ?? '',
            ];
        }

        $writer = new OfficeOpenXmlSpreadsheetWriter;
        $writer->addSheet(TallyPrimeTemplates::WORKSHEET_LEDGER, TallyPrimeTemplates::ledgerColumns(), $rows);

        return [
            'binary' => $writer->toBinary(),
            'count' => count($rows),
        ];
    }
}
