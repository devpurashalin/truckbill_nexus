<?php

declare(strict_types=1);

namespace App\Domains\Accounting\Tally;

use App\Domains\Accounting\Enums\AccountingVoucherType;
use App\Domains\Accounting\Enums\AccountNature;
use App\Domains\Accounting\Enums\CostCentreKind;
use App\Models\AccountGroup;
use App\Models\CompanyTallyExportSetting;
use App\Models\CostCentre;
use App\Models\GlLedger;

final class TallyNameMapper
{
    /**
     * @var array<string, string>
     */
    private const DEFAULT_GROUP_ALIASES = [
        'Cash-in-Hand' => 'Cash-in-Hand',
        'Bank Accounts' => 'Bank Accounts',
        'Sundry Debtors' => 'Sundry Debtors',
        'Sundry Creditors' => 'Sundry Creditors',
        'Duties & Taxes' => 'Duties & Taxes',
        'Direct Incomes' => 'Direct Incomes',
        'Direct Expenses' => 'Direct Expenses',
        'Indirect Expenses' => 'Indirect Expenses',
        'Capital Account' => 'Capital Account',
        'Current Liabilities' => 'Current Liabilities',
        'Loans and Advances (Asset)' => 'Loans & Advances (Asset)',
    ];

    public function groupName(AccountGroup $group, ?CompanyTallyExportSetting $settings): string
    {
        $custom = $settings?->group_mappings[$group->id] ?? null;
        if (is_string($custom) && $custom !== '') {
            return TallySpreadsheetSanitizer::cellString($custom);
        }

        $mapped = self::DEFAULT_GROUP_ALIASES[$group->name] ?? $group->name;

        return TallySpreadsheetSanitizer::cellString($mapped);
    }

    public function ledgerName(GlLedger $ledger, ?CompanyTallyExportSetting $settings): string
    {
        $custom = $settings?->ledger_mappings[$ledger->id] ?? null;
        if (is_string($custom) && $custom !== '') {
            return TallySpreadsheetSanitizer::cellString($custom);
        }

        return TallySpreadsheetSanitizer::cellString($ledger->name);
    }

    public function costCentreName(CostCentre $costCentre, ?CompanyTallyExportSetting $settings): string
    {
        $custom = $settings?->cost_centre_mappings[$costCentre->id] ?? null;
        if (is_string($custom) && $custom !== '') {
            return TallySpreadsheetSanitizer::cellString($custom);
        }

        return TallySpreadsheetSanitizer::cellString($costCentre->name);
    }

    public function voucherTypeLabel(AccountingVoucherType $type, ?CompanyTallyExportSetting $settings): string
    {
        $default = match ($type) {
            AccountingVoucherType::Opening => 'Journal',
            default => $type->label(),
        };

        $custom = $settings?->voucher_type_mappings[$type->value] ?? null;

        return TallySpreadsheetSanitizer::cellString(is_string($custom) && $custom !== '' ? $custom : $default);
    }

    public function groupNature(AccountNature $nature): string
    {
        return match ($nature) {
            AccountNature::Asset => 'Assets',
            AccountNature::Liability => 'Liabilities',
            AccountNature::Income => 'Income',
            AccountNature::Expense => 'Expenses',
            AccountNature::Equity => 'Capital',
        };
    }

    public function costCentreCategory(CostCentreKind $kind): string
    {
        return match ($kind) {
            CostCentreKind::Branch => 'Branch',
            CostCentreKind::Vehicle => 'Vehicle',
            CostCentreKind::Trip => 'Trip',
            CostCentreKind::Department => 'Department',
            CostCentreKind::Project => 'Project',
            CostCentreKind::Company => 'Company',
            CostCentreKind::Custom => 'Custom',
        };
    }
}
