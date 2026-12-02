# Accounting Implementation & Reconciliation Register

Updated: 2026-12-02 (local commits; no push)

## Stages completed

| Stage | Scope                                                                                                                                                                                           | Evidence                                   |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| 1     | Operational corrections (TDS UI, Broker Goods Type, Voucher Paid accounts, Bilty POD authority, Invoice Receive Payment, Company `tds_submission_day`)                                          | `00cc507`                                  |
| 2     | Company TDS period Open → Locked → Submitted                                                                                                                                                    | `5af4184`                                  |
| 3     | Accounting Dashboard KPIs; Account Groups; Financial Years; TDS Periods UI; Bank statement CSV import/match                                                                                     | `4fa3eba`, `7c20f0f`                       |
| 4     | Cost Centres master + voucher-line allocation + Cost Centre Summary; Trial Balance drill-down                                                                                                   | `3243b74`                                  |
| 5     | Cash Flow; Funds Flow; GST/TDS → TDS Periods link; Voucher Registers via Day Book type filter                                                                                                   | `fe07abc`, `2f44355`                       |
| 7     | Excel/CSV/print-HTML exports; Branch/Vehicle/Trip cost-centre provisioning; year-end carry; keyboard shortcuts; Broker bill-wise allocation; customer advances; `view_financial` statement gate | `f4bb61b`, `c09b78c`, `d81c19b`, `0037536` |
| 7+    | Native TallyPrime XLSX export (`TallyExportService`), workspace, history, Export for Tally UI                                                                                                   | local (pending commit)                     |

Stage 6 is not a separate commit series. The items previously listed as Stage 7 polish are the Stage 7 row above. Certification: `docs/implementation/ACCOUNTING_STAGE7_ACCEPTANCE_REPORT.md`.

## Authoritative surfaces

- Chart of Accounts: Account Groups + Ledgers
- Posting engine: `VoucherPostingService` (single double-entry engine) + `OperationalAccountingPoster` (idempotent `accounting_posting_links`)
- Activation and catch-up: `AccountingActivationLifecycleService`
- Financial Years: `AccountingPeriodService` (1 Apr–31 Mar). Close runs `YearEndCloseService` and then locks the year.
- TDS periods: `TdsPeriodService` (locking day = Company `tds_submission_day`)
- Bank reconciliation: ledger clearing dates + optional CSV statement import (`BankStatementImportService`)
- Cost Centres: `CostCentreProvisioningService` seeds Branch, own Vehicle, and Trip centres once per source; `CostCentreService` is the manual master and summary
- Cash Flow: `AccountingWorkspaceService::cashFlow`
- Funds Flow: `AccountingWorkspaceService::fundsFlow`
- Voucher Registers: Day Book with `voucher_type` filter (Sales/Purchase/Payment/Receipt/Journal/Contra/Credit Note/Debit Note)
- Exports: `AccountingReportExporter` (Excel SpreadsheetML, CSV, print HTML). Binary PDF is not packaged.
- Customer advances: an unallocated Receipt credits `Customer Advances`. A Receipt allocated to a Broker invoice credits `Customer Receivables`.
- Financial statements: P&L, Balance Sheet, Cash Flow, and Funds Flow require `branch.accounting.view_financial`

## Implemented in Stage 7

- Branch, own Vehicle, and Trip cost centres are auto-seeded and renamed with the master. Re-seeding does not insert a second centre for the same source.
- Report export actions cover Trial Balance, P&L, Balance Sheet, Cash Flow, Funds Flow, Day Book, ledger statement, outstanding, tax summary, cost-centre summary, bank reconciliation, and cash/bank book.
- Accounting workspace and voucher create share the shortcut list (F4–F9, Ctrl/Cmd+Shift+C/D/L, Alt/Option line keys, Ctrl/Cmd+Enter review, Escape). Review opens the existing confirmation and does not post.
- Payment, Receipt, Credit Note, and Debit Note lines on a party receivable or payable ledger can select a Broker invoice (`broker_invoice_id`) or On Account.

## Remaining and deferred

- Statutory GST/TDS filing and production reliance on posting maps: **Pending external validation**. No new Product Owner approval is claimed.
- Binary PDF (DomPDF or another engine): deferred. No spreadsheet or PDF package was added.
- Manual voucher bill allocation for OwnFleet trip invoices and Partload invoices. Voucher create allocates Broker invoices only.
- `branch.accounting.view_financial` is catalogue data in `RbacSeeder`. A database that is not re-seeded does not gain the permission from the Stage 7 schema.
- Formal Phase 8 closure and production deployment are not approved.
- Browser QA for the two accounting Playwright files passed 6/6 on system Chrome. Managed Chromium is not installed in the local Playwright cache. Detail: `docs/implementation/ACCOUNTING_STAGE7_ACCEPTANCE_REPORT.md`.

## Financial verification posture

Do not weaken debit=credit, Trial Balance, Balance Sheet, outstanding, advance, GST/TDS, or idempotent posting assertions.

Certification on PostgreSQL `nexus_test` at `127.0.0.1:5432`: `AccountingFinancialReconciliationMatrixTest` 1 passed, 84 assertions. Earlier Stage 3–5 checks on PG `:5433` are unchanged history.
