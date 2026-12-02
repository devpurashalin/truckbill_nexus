<?php

declare(strict_types=1);

namespace App\Domains\Accounting\Tally;

/**
 * Column and worksheet contracts aligned with TallyPrime Default Template (Sample Excel import).
 *
 * Minimum supported release: TallyPrime 5.0 (see docs/engineering/TALLY_EXPORT.md).
 *
 * @see https://help.tallysolutions.com/how-to-import-data-using-sample-excel-files-tallyhelp/
 */
final class TallyPrimeTemplates
{
    public const MINIMUM_TALLYPRIME_VERSION = '5.0';

    public const WORKSHEET_GROUP = 'Group';

    public const WORKSHEET_LEDGER = 'Ledger';

    public const WORKSHEET_COST_CENTRE = 'Cost Centre';

    public const WORKSHEET_VOUCHERS = 'All Vouchers';

    public const WORKSHEET_RECONCILIATION = 'Export Reconciliation';

    /**
     * @return list<string>
     */
    public static function groupColumns(): array
    {
        return [
            'Name',
            'Parent Group Name',
            'Nature of Group',
        ];
    }

    /**
     * @return list<string>
     */
    public static function ledgerColumns(): array
    {
        return [
            'Name',
            'Group Name',
            'Opening Balance',
            'Opening Dr/Cr',
            'Maintain balances bill-by-bill',
            'Credit Period',
            'Mailing Name',
            'Address',
            'State',
            'Country',
            'Pincode',
            'PAN',
            'GST Registration Type',
            'GSTIN',
            'Mobile No',
            'Phone No',
            'Bank Account Number',
            'IFSC Code',
            'Bank Name',
        ];
    }

    /**
     * @return list<string>
     */
    public static function costCentreColumns(): array
    {
        return [
            'Name',
            'Category Name',
        ];
    }

    /**
     * Multi-row voucher import (ledger amounts in two columns).
     *
     * @return list<string>
     */
    public static function voucherColumns(): array
    {
        return [
            'Date',
            'Voucher Type Name',
            'Voucher Number',
            'Ledger Name',
            'Ledger Amount Dr',
            'Ledger Amount Cr',
            'Item Description',
            'Bill Allocations Name',
            'Bill Allocations BillType',
            'Bill Allocations Amount',
            'Cost Centre Name',
        ];
    }

    /**
     * @return list<string>
     */
    public static function reconciliationColumns(): array
    {
        return [
            'Voucher ID',
            'Voucher Date',
            'Voucher Type',
            'Voucher Number',
            'Total Debit',
            'Total Credit',
            'Line Count',
            'Fingerprint',
            'Previously Exported',
            'Previously Imported',
            'Status',
        ];
    }

    public static function voucherDateFormat(): string
    {
        return 'd-M-Y';
    }
}
