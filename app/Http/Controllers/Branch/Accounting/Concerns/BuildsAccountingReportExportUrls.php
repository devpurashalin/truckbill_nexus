<?php

declare(strict_types=1);

namespace App\Http\Controllers\Branch\Accounting\Concerns;

/**
 * Excel and print-HTML links that keep the report filters currently on screen.
 */
trait BuildsAccountingReportExportUrls
{
    /**
     * @param  array<string, scalar|null>  $filters
     * @return array{excel: string, pdf: string}
     */
    protected function accountingReportExportUrls(string $report, array $filters): array
    {
        $query = ['report' => $report];

        foreach ($filters as $key => $value) {
            if ($value === null || $value === '') {
                continue;
            }

            $query[$key] = $value;
        }

        return [
            'excel' => route('branch.accounting.reports.export', [...$query, 'format' => 'excel'], absolute: false),
            'pdf' => route('branch.accounting.reports.export', [...$query, 'format' => 'pdf'], absolute: false),
        ];
    }
}
