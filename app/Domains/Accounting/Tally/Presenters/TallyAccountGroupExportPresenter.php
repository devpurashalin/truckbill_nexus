<?php

declare(strict_types=1);

namespace App\Domains\Accounting\Tally\Presenters;

use App\Domains\Accounting\Tally\OfficeOpenXmlSpreadsheetWriter;
use App\Domains\Accounting\Tally\TallyNameMapper;
use App\Domains\Accounting\Tally\TallyPrimeTemplates;
use App\Models\AccountGroup;
use App\Models\Company;
use App\Models\CompanyTallyExportSetting;

final class TallyAccountGroupExportPresenter
{
    public function __construct(private readonly TallyNameMapper $mapper) {}

    /**
     * @return array{binary: string, count: int}
     */
    public function build(Company $company, ?CompanyTallyExportSetting $settings): array
    {
        $groups = AccountGroup::query()
            ->where('company_id', $company->id)
            ->whereNull('deleted_at')
            ->with('parent')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();

        $rows = [];
        foreach ($groups as $group) {
            $rows[] = [
                $this->mapper->groupName($group, $settings),
                $group->parent !== null ? $this->mapper->groupName($group->parent, $settings) : '',
                $this->mapper->groupNature($group->nature),
            ];
        }

        $writer = new OfficeOpenXmlSpreadsheetWriter;
        $writer->addSheet(TallyPrimeTemplates::WORKSHEET_GROUP, TallyPrimeTemplates::groupColumns(), $rows);

        return [
            'binary' => $writer->toBinary(),
            'count' => count($rows),
        ];
    }
}
