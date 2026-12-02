<?php

declare(strict_types=1);

namespace App\Domains\Accounting\Tally\Presenters;

use App\Domains\Accounting\Tally\OfficeOpenXmlSpreadsheetWriter;
use App\Domains\Accounting\Tally\TallyNameMapper;
use App\Domains\Accounting\Tally\TallyPrimeTemplates;
use App\Models\Company;
use App\Models\CompanyTallyExportSetting;
use App\Models\CostCentre;

final class TallyCostCentreExportPresenter
{
    public function __construct(private readonly TallyNameMapper $mapper) {}

    /**
     * @return array{binary: string, count: int}
     */
    public function build(Company $company, ?CompanyTallyExportSetting $settings): array
    {
        $costCentres = CostCentre::query()
            ->where('company_id', $company->id)
            ->whereNull('deleted_at')
            ->where('is_active', true)
            ->orderBy('name')
            ->get();

        $rows = [];
        foreach ($costCentres as $costCentre) {
            $rows[] = [
                $this->mapper->costCentreName($costCentre, $settings),
                $this->mapper->costCentreCategory($costCentre->kind),
            ];
        }

        $writer = new OfficeOpenXmlSpreadsheetWriter;
        $writer->addSheet(
            TallyPrimeTemplates::WORKSHEET_COST_CENTRE,
            TallyPrimeTemplates::costCentreColumns(),
            $rows,
        );

        return [
            'binary' => $writer->toBinary(),
            'count' => count($rows),
        ];
    }
}
