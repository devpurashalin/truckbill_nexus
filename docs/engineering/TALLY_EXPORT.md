# TallyPrime Excel Export (Accounting)

## Minimum TallyPrime version

**TallyPrime 5.0** (Default Template / Sample Excel import workflows documented on Tally Help, November 2026).

## Architecture

Central service: `App\Domains\Accounting\Tally\TallyExportService`

Presenters (template builders):

- `TallyAccountGroupExportPresenter` — worksheet `Group`
- `TallyLedgerExportPresenter` — worksheet `Ledger`
- `TallyCostCentreExportPresenter` — worksheet `Cost Centre`
- `TallyVoucherExportPresenter` — worksheet `All Vouchers` (multi-row, two amount columns)
- `TallyReconciliationExportPresenter` — verification workbook (not for Tally import)

XLSX generation uses `OfficeOpenXmlSpreadsheetWriter` (native OOXML via `ZipArchive`, no PhpSpreadsheet).

## Import certification status

| Check                                                                               | Status                                             |
| ----------------------------------------------------------------------------------- | -------------------------------------------------- |
| Automated XLSX / worksheet / header validation                                      | Implemented (Pest)                                 |
| Disposable TallyPrime company import (masters, 8 voucher types, bill-wise, GST/TDS) | **Pending** — requires licensed TallyPrime install |

Do not claim native import certification until the Product Owner records a successful disposable-company import run.

## Customer import order (README.txt in ZIP)

1. Back up the Tally company.
2. Import Account Groups.
3. Import Ledger Masters (opening balances optional per company setting).
4. Import Cost Centres when used.
5. Import voucher workbooks per register.
6. Reconcile counts using `12_Export_Reconciliation.xlsx` (do not import this file into Tally).

## Permissions

`branch.accounting.tally.export` — separate from ordinary report Excel/PDF export.

## Export history

Table `tally_export_batches` stores export reference, checksum, voucher fingerprints, and optional import confirmation (download does **not** mark vouchers as imported).
