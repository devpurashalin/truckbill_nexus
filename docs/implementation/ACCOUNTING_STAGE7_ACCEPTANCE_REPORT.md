# Accounting Stage 7 acceptance report

Date: 2026-12-02. Local only. No push. This is an implementation and evidence record. It is not a formal Phase 8 closure and it does not approve production deployment or statutory filing.

## Commits

Baseline before this cycle: `41418ab` (`fix(ci): clear Actions #173 Larastan and paid-voucher demo failures`).

| Commit    | Subject                                                                                   |
| --------- | ----------------------------------------------------------------------------------------- |
| `6e54fc5` | fix(ci-174): resolve accounting session, posting, POD and legacy regression failures      |
| `f4bb61b` | feat(accounting): add Excel CSV and print-HTML report exports                             |
| `c09b78c` | feat(accounting): auto-provision cost centres and year-end carry-forward                  |
| `d81c19b` | feat(accounting): add Tally-style shortcuts and bill-wise voucher allocation              |
| `0037536` | feat(accounting): post customer advances and gate financial statements (`view_financial`) |
| `3a873a5` | test(accounting): certify the Stage 7 financial reconciliation matrix                     |
| `42e7756` | docs(accounting): record Stage 7 acceptance and ADR-010 evidence                          |

Documentation tip commits after `42e7756` only refine this report. Verify the tip with `git rev-parse HEAD`. Initial baseline: `41418ab`. No remote push by this agent.

## CI #174 causes

`6e54fc5` records the fix. The commit message names the failures it cleared:

- Accounting HTTP tests were not claiming the customer session the same way the suite does. `accountingActAs` was aligned with test-claim session claiming.
- Paid voucher posting required a Cash account and was failing when that account was absent.
- FTL invoice requests were validated before authorization.
- Callers still used superseded POD, navigation, and voucher contracts after those flows changed.

This report does not restate a GitHub Actions log that was not re-downloaded. The causes above are the ones written in `6e54fc5`.

## Coverage matrix

| Control                              | Result                      | Evidence                                                                                                                                                                                                                                                                 |
| ------------------------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Posted voucher debit = credit        | Verified                    | `AccountingFinancialReconciliationMatrixTest` sums persisted lines and matches `total_debit` / `total_credit` before and after year-end                                                                                                                                  |
| Trial Balance balanced               | Verified                    | Period debit = period credit, and closing debit = closing credit, on the current year and on the carried year                                                                                                                                                            |
| Balance Sheet balanced               | Verified                    | `balanceSheet.balanced` and assets = liabilities + equity, with net profit equal to P&L                                                                                                                                                                                  |
| P&L matches GL                       | Verified                    | Income and expense totals recomputed from posted income and expense lines equal `profitAndLoss`                                                                                                                                                                          |
| Cash-flow identity                   | Verified                    | Receipts − payments = net change, and opening + net change = closing                                                                                                                                                                                                     |
| Customer and transporter outstanding | Verified                    | `AccountingReconciliationService` customer receivables and transporter payables variance `0.00`, operational amount = GL amount                                                                                                                                          |
| Advances                             | Verified                    | On-account receipt of `1500.00` sits on Customer Advances (credit). Driver advances reconcile at `0.00`                                                                                                                                                                  |
| Cost-centre no duplication           | Verified                    | Re-seed does not add a row; no source pair has more than one centre; the hire voucher allocates a single centre                                                                                                                                                          |
| Year-end carry                       | Verified                    | One close link and one opening link; a second close does not post again; prior-year net profit is unchanged; income and expense ledgers are absent from the next Trial Balance; Retained Earnings opening equals that profit or loss; Cash opening equals pre-close cash |
| Period lock                          | Verified                    | A voucher dated in the closed year throws `Cannot post into a closed accounting period.`                                                                                                                                                                                 |
| Reversals                            | Verified in the browser     | `VoucherPostingService::reverse` swaps lines and refuses a second reversal. The matrix test does not post a reversal. Playwright posted a journal and reversed it through the confirmation dialog                                                                        |
| Idempotent posting links             | Implemented                 | Unique `(company_id, source_type, source_id, posting_purpose)`. The matrix asserts one `hire_recognized` link and one of each year-end purpose                                                                                                                           |
| Statutory GST/TDS filing             | Pending external validation | ADR-010. No Product Owner sign-off invented                                                                                                                                                                                                                              |

Operational zero-variance cases for paid advances, adjustments, Partload challans, and inactive Accounting remain in `OperationalAccountingReconciliationStage7Test`. They were not re-run in this pass.

## Test results

Database: PostgreSQL `nexus_test` at `127.0.0.1:5432`, user `nexus_user`.

```
php artisan test --compact tests/Feature/Accounting/AccountingFinancialReconciliationMatrixTest.php
```

Result: **1 passed, 84 assertions**, about 10.3 seconds on the final run. Commit `3a873a5`. The first run failed because the same `AccountingWorkspaceService` instance had cached the pre-close year and then reported a zero profit for the closed year. A new service instance reports the prior profit unchanged (`-7500.00` in this fixture, the hire expense with no income). That matches `YearEndCloseCarryForwardTest`, which already resolves a fresh service after close. Application code was not changed.

## Export status

Implemented in `f4bb61b` without a new Composer or npm package:

- Excel is SpreadsheetML (`.xls`) so amount cells open as numbers.
- CSV is UTF-8 with a BOM.
- PDF is print-ready HTML (`.html`) for the browser print-to-PDF path already used by subscription invoices.

Reports: Trial Balance, P&L, Balance Sheet, Cash Flow, Funds Flow, Day Book, ledger statement, outstanding, tax summary, cost-centre summary, bank reconciliation, cash/bank book.

Binary DomPDF (or another PDF engine) is deferred until a package is approved.

`view_financial` (`0037536`) gates P&L, Balance Sheet, Cash Flow, and Funds Flow, including their exports.

## ADR-010 status

Status remains **Accepted** (PO-ERP-001, 26 November 2026).

`docs/architecture-decisions/ADR-010-accounting-posting-consistency.md` now has an Implementation Evidence section for `VoucherPostingService`, `OperationalAccountingPoster` and posting-link idempotency, `AccountingActivationLifecycleService`, `CostCentreProvisioningService`, `YearEndCloseService`, period locking, and reversals.

Statutory GST/TDS filing and production reliance on the posting maps stay **Pending external validation**.

Governing notes that only removed a present-tense "ADR-010 remains Pending" contradiction:

- `docs/governing/Memory.md` current status and agent protocol
- `docs/governing/Phases.md` Phase 3 gate sentence and Phase 8 local-status sentence
- `docs/governing/Architecture.md` §7

`Rules.md` §13 and `PRD.md` §15 already say the posting maps need accountant/tax-advisor validation and that this is Pending. That is still true, so those sections were not rewritten. `Design.md` §7 describes the accounting UI and does not say it is unbuilt, so it was not edited. Historical Memory rows that said ADR-010 was pending on an earlier date were left as history.

## Migration notes

- `database/migrations/2026_12_02_113227_add_source_to_cost_centres_table.php` adds nullable `source_type` and `source_id` plus unique `cost_centres_company_source_unique` on `(company_id, source_type, source_id)`. Both-null manual centres do not collide. The migration is written for PostgreSQL and MySQL.
- Year-end, exports, shortcuts, bill-wise allocation, and customer-advance retargeting did not add tables. They use vouchers, posting links, and `broker_invoice_id` on voucher lines.
- `branch.accounting.view_financial` is inserted by `RbacSeeder` and granted in `LocalDemoWorkspaceSeeder`. It is not a schema migration. An existing database gains it when RBAC is seeded again.

## Browser QA

Command: `E2E_REQUIRE_DEMO=1 E2E_DEV_DATABASE=nexus PLAYWRIGHT_USE_SYSTEM_CHROME=1 npx playwright test tests/e2e/accounting`.

The dev server already listening on `127.0.0.1:8000` was reused. Global setup was pointed at the development database `nexus` so it would not touch `nexus_test`.

Result: **6 passed (57.1s)**.

| Journey                                                                                               | Result | Time  |
| ----------------------------------------------------------------------------------------------------- | ------ | ----- |
| Voucher review shows the ledger table and blocks an unbalanced entry                                  | Passed | 10.9s |
| Journal posts through review and is reversed through the reversal confirmation                        | Passed | 13.6s |
| Fund transfer review shows the contra entry and blocks a same-account transfer                        | Passed | 5.9s  |
| Opening balance review totals the opening lines                                                       | Passed | 8.7s  |
| Activation cutover and catch-up require review                                                        | Passed | 6.2s  |
| Gateway, Day Book, voucher create, ledgers, Trial Balance, P&L, Balance Sheet, Cash Book, Outstanding | Passed | 7.1s  |

Two earlier attempts did not exercise the UI:

1. The shell still had `DB_DATABASE=nexus_test` from the Pest run. `e2e:ensure-broker-journey` refused to write fixtures into the PHPUnit database. That attempt was not a product failure.
2. Playwright's managed Chromium was missing (`chromium_headless_shell-1200` under `~/Library/Caches/ms-playwright`). A default `npx playwright test` without `PLAYWRIGHT_USE_SYSTEM_CHROME=1` still cannot launch until `npx playwright install` is run. The passing run used the installed Google Chrome channel, which the Playwright config already supports.

Journeys that exist and were in scope:

- `tests/e2e/accounting/workspace-smoke.spec.ts` — gateway, Day Book, voucher create, ledgers, Trial Balance, P&L, Balance Sheet, Cash Book, Outstanding. Requires `E2E_REQUIRE_DEMO=1`.
- `tests/e2e/accounting/confirmation-dialogs.spec.ts` — voucher review and unbalanced block, journal post and reversal, fund transfer, opening balances, activation cutover and catch-up. Serial. Requires `E2E_REQUIRE_DEMO=1`.

There is no separate Playwright file for cost centres, year-end, exports, or customer advances. Those controls are covered by Pest, not by a browser journey.

## Remaining gaps

- Statutory GST/TDS filing: Pending external validation.
- Binary PDF packaging: deferred, no package approval.
- Manual bill-wise allocation does not cover OwnFleet trip invoices or Partload invoices.
- `view_financial` depends on an RBAC re-seed outside `migrate`.
- Phase 8 is not formally closed. Production deployment, live Razorpay, and production tax invoices remain unapproved.
- The matrix fixture does not post a reversal or a Partload document. Reversal was exercised in Playwright. Partload zero-variance remains in `OperationalAccountingReconciliationStage7Test`, which was not re-run in this pass.
- All-time ledger reads include both the original vouchers and the next year's opening voucher. Period reports exclude that double count. Reconciliation for certification was taken before year-end close.

## Readiness assessment

Local Accounting Stages 1–7 are implemented on this branch: posting, activation, reports, exports (Excel, CSV, print HTML), automatic cost centres, year-end carry, shortcuts, Broker bill-wise allocation, customer advances, and the financial-statement permission.

That is not production filing readiness and not a deployment approval. Statutory maps remain pending external validation. The accounting Playwright files that exist passed 6/6. Cost centres, year-end, exports, and customer advances were not given their own browser journeys.

## Financial verification posture

Debit = credit, Trial Balance, Balance Sheet, outstanding, advances, and idempotent posting assertions in the new matrix test are equalities on persisted amounts. None were relaxed to a tolerance.
