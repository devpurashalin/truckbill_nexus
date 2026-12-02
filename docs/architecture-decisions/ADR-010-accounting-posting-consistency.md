# ADR-010: Accounting Posting Consistency

| Field  | Value                              |
| ------ | ---------------------------------- |
| ADR ID | ADR-010                            |
| Title  | Accounting Posting Consistency     |
| Status | Accepted (PO-ERP-001, 26 Nov 2026) |
| Date   | 2026-11-21; Accepted 2026-11-26    |

## Context

Architecture §7 requires balanced posted vouchers, immutability, reversals, and either same-database atomic operational+accounting posting where practical, or async posting with explicit pending state and reconciliation. PRD/Rules posting maps remain subject to professional tax/accountant validation before production statutory reliance (AUD-GOV-006 / TB-TAX-001), but local ERP implementation is authorized under PO-ERP-001.

## Decision

- Product rules for immutability, balance and reversal are **Accepted** as documented.
- **Default strategy: synchronous** posting in the same database transaction as the operational financial event (`AuditedTransaction`), with source idempotency `(source_type, source_id, posting_purpose)`.
- **Hybrid exception:** document types that cannot share a transaction (external webhooks, long-running imports) use durable outbox + `accounting_posting_links` pending/failed states with explicit reconciliation.
- Posting maps ship as documented defaults for transport workflows; statutory production filing readiness remains Pending external validation.

## Alternatives

1. Always synchronous posting in the same DB transaction.
2. Always asynchronous posting with pending UI states.
3. Hybrid by document type (**selected** — sync default, async only when required).

## Consequences

- Accounting foundation and operational bridges may proceed under PO-ERP-001.
- Production statutory filing / live tax rates still require external validation before production deploy.

## Security implications

Financial integrity failures are high-severity business and compliance risks.

## Related requirements

TB-ACC-001, TB-ACC-002, TB-ACC-003, TB-PTL-004

## Related audit findings

AUD-GOV-006, AUD-ARCH-002

## Implementation evidence

Status remains **Accepted** (PO-ERP-001, 26 November 2026). This section records the architecture that is in the code. It does not add a Product Owner approval, and it does not treat statutory GST or TDS filing as validated.

- **`VoucherPostingService`** is the single double-entry engine. It posts only inside an open financial year, rejects a voucher whose debit total does not equal its credit total, stores posted vouchers as immutable, and corrects them by reversal. A reversal swaps each line, points `reversal_of_voucher_id` at the original, and is itself rejected if the target is already a reversal or is not posted.
- **`OperationalAccountingPoster`** translates Broker, OwnFleet, Partload, and related operational events into that engine. It auto-posts only when the company holds the Accounting add-on. Each event is tied to `accounting_posting_links` with idempotency `(company_id, source_type, source_id, posting_purpose)` (`accounting_posting_links_source_unique`). A unique-constraint race returns the voucher already posted for that key.
- **`AccountingActivationLifecycleService`** records cutover, opening-balance bring-forward, expiry (historical vouchers stay; ordinary new auto-posting stops), and renewal catch-up of eligible unposted events without a second link.
- **`CostCentreProvisioningService`** seeds one centre per Branch, own Vehicle, and Trip (or Broker Bilty), keyed by `cost_centres.company_source_unique`. Operational income and expense lines receive the most specific centre. Re-seeding updates the name and does not insert a second centre for the same source. Balance-sheet control lines are not allocated.
- **`YearEndCloseService`** runs when a financial year is closed. It posts one closing journal on the period end (income and expense into Retained Earnings) and one opening voucher on the next 1 April for balance-sheet balances only. Both links use source type `accounting.year_end`. A second close does not post again. Period reports ignore the closing journal so the closed year's profit stays visible, and they treat the opening voucher as the next year's opening balance.
- **Period locking.** `AccountingPeriodService::assertOpenForPosting` rejects a voucher dated in a Closed year. Reopen requires a remark and is audited. Close and reopen run in `AuditedTransaction`.
- **Synchronous default.** Operational posting runs in the same database transaction as the financial event. The posting-link pending and failed statuses remain the hybrid seam for a source that cannot share that transaction. There is no separate asynchronous posting worker in this stage.

Statutory GST and TDS filing, live tax-rate sign-off, and production reliance on the posting maps remain **Pending external validation**. That gate is unchanged.
