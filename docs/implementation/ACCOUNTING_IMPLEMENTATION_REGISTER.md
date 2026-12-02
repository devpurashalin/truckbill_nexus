# Accounting Implementation & Reconciliation Register

Updated: 2026-12-02 (local commits; no push)

## Stages completed

| Stage       | Scope                                                                                                                                                  | Evidence              |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------- |
| 1           | Operational corrections (TDS UI, Broker Goods Type, Voucher Paid accounts, Bilty POD authority, Invoice Receive Payment, Company `tds_submission_day`) | `00cc507`             |
| 2           | Company TDS period Open → Locked → Submitted                                                                                                           | `5af4184`             |
| 3           | Accounting Dashboard KPIs; Account Groups; Financial Years; TDS Periods UI; Bank statement CSV import/match                                            | `4fa3eba`, `7c20f0f`  |
| 4           | Cost Centres master + voucher-line allocation + Cost Centre Summary; Trial Balance drill-down                                                          | `3243b74`             |
| 5 (partial) | Cash Flow Statement; GST/TDS summary link to TDS Periods; ledger statement period totals                                                               | `fe07abc` + follow-up |

## Authoritative surfaces

- Chart of Accounts: Account Groups + Ledgers
- Posting engine: `VoucherPostingService` + `OperationalAccountingPoster`
- Financial Years: `AccountingPeriodService` (1 Apr–31 Mar)
- TDS periods: `TdsPeriodService` (locking day = Company `tds_submission_day`)
- Bank reconciliation: ledger clearing dates + optional CSV statement import (`BankStatementImportService`)
- Cost Centres: `CostCentreService` (optional `accounting_voucher_lines.cost_centre_id`)
- Cash Flow: `AccountingWorkspaceService::cashFlow`

## Known remaining gaps (Stages 5–7)

- Richer Cost Centre kinds auto-seeded from Branch / Vehicle / Trip
- Full Tally-style voucher keyboard shortcut matrix polish
- Dedicated Sales / Purchase / Journal / Payment / Receipt registers as separate routes (Day Book already filters by type)
- Funds Flow statement and export packaging for every report
- Formal Accounting activation cutover certification pack + browser QA evidence matrix

## Financial verification posture

Do not weaken debit=credit, Trial Balance, Balance Sheet, outstanding, advance, GST/TDS, or idempotent posting assertions.
