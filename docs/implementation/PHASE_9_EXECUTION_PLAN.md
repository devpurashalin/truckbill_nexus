# Phase 9 — Notifications and Communications (execution plan)

**Status:** In active implementation (notification bell, templates, sandbox channels, credit ledger). **Do not claim Phase 9 complete** until exit criteria below are met — see `docs/implementation/PHASE_9_IMPLEMENTATION_MATRIX.md`.

## Exit criteria (Phases.md)

In-app centre, recipient rules, templates, SMS / WhatsApp / Email adapters, callbacks, service credits, usage, failure queues; deduplicated delivery, accurate provider states, consent, credit reservation tests.

## Delivery batches (proposed)

| Batch | Scope                                                                                                  |
| ----- | ------------------------------------------------------------------------------------------------------ |
| 9A    | DB: in-app notifications, communication requests, credit ledger; domain events + after-commit dispatch |
| 9B    | Notification Centre UI (bell, list, read state)                                                        |
| 9C    | Email adapter (extend Laravel Mail); SMS / WhatsApp adapter interfaces + fakes                         |
| 9D    | Templates (Internal Admin) + Owner communication settings (explicit company select)                    |
| 9E    | Manual share on operational documents; credit reservation + callbacks                                  |
| 9F    | Certification tests + browser evidence                                                                 |

## Dependencies

Owner Panel sessionless company selection for Owner notification / print configuration pages.

## Parallel tests

Use `composer test:parallel -- tests/Feature/Notifications` (8 processes) once 9A+ tests exist.
