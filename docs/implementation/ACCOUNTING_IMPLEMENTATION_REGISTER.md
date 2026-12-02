# Accounting Implementation & Reconciliation Register

Updated: 2026-12-02 (local commits; no push)

## Stages completed

| Stage | Scope                                                                                                                                                  | Evidence             |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------- |
| 1     | Operational corrections (TDS UI, Broker Goods Type, Voucher Paid accounts, Bilty POD authority, Invoice Receive Payment, Company `tds_submission_day`) | `00cc507`            |
| 2     | Company TDS period Open → Locked → Submitted                                                                                                           | `5af4184`            |
| 3     | Accounting Dashboard KPIs; Account Groups; Financial Years; TDS Periods UI; Bank statement CSV import/match                                            | `4fa3eba`, `7c20f0f` |
| 4     | Cost Centres master + voucher-line allocation + Cost Centre Summary; Trial Balance drill-down                                                          | `3243b74`            |
| 5     | Cash Flow; Funds Flow; GST/TDS → TDS Periods link; Voucher Registers via Day Book type filter                                                          | `fe07abc`…this batch |

## Authoritative surfaces

- Chart of Accounts: Account Groups + Ledgers
- Posting engine: `VoucherPostingService` + `OperationalAccountingPoster`
- Financial Years: `AccountingPeriodService` (1 Apr–31 Mar)
- TDS periods: `TdsPeriodService` (locking day = Company `tds_submission_day`)
- Bank reconciliation: ledger clearing dates + optional CSV statement import (`BankStatementImportService`)
- Cost Centres: `CostCentreService` (optional `accounting_voucher_lines.cost_centre_id`)
- Cash Flow: `AccountingWorkspaceService::cashFlow`
- Funds Flow: `AccountingWorkspaceService::fundsFlow`
- Voucher Registers: Day Book with `voucher_type` filter (Sales/Purchase/Payment/Receipt/Journal/Contra/Credit Note/Debit Note)

## Known remaining gaps (Stage 7 polish)

- Richer Cost Centre kinds auto-seeded from Branch / Vehicle / Trip
- Excel / PDF export packaging for every report
- Formal browser QA evidence matrix across all Accounting journeys
- OwnFleet and Partload bill allocation on manual vouchers (voucher create allocates Broker invoices only)

## Keyboard shortcuts and bill-wise entry

Accounting workspace and voucher create share a shortcut list (F4–F9, Ctrl/Cmd+Shift+C/D/L, Alt/Option line keys, Ctrl/Cmd+Enter review, Escape). Review opens the existing confirmation and does not post. Payment, Receipt, Credit Note, and Debit Note lines on a party receivable or payable ledger can select a Broker invoice (`broker_invoice_id`) or On Account.

## Financial verification posture

Do not weaken debit=credit, Trial Balance, Balance Sheet, outstanding, advance, GST/TDS, or idempotent posting assertions.

Focused verification (PG `:5433`): Account Groups/Periods/TDS UI, Bank statement import, Cost Centres, Financial Statements (P&L/BS/Cash Flow/Funds Flow).
