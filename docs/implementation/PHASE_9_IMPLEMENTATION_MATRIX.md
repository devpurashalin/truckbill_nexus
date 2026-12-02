# Phase 9 implementation matrix

**Baseline:** remote `13df5ea`. **Local progress:** through `024c51c` (CI #181 fix + Phase 9 incremental completion). **PO certification:** not complete until remote CI green, Playwright evidence, and full operational event catalog wired.

| Requirement                     | Status                        | Evidence                                                                                          |
| ------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------- |
| Notification DB foundation      | Implemented & verified        | Migration `2026_12_02_174505_*`                                                                   |
| In-app centre                   | Implemented & verified        | `NotificationCentreController`, `InAppNotificationCentreTest`                                     |
| Notification bell (all shells)  | Implemented & verified        | `notification-bell.tsx`, shared `notifications` props                                             |
| After-commit dispatch           | Implemented & verified        | `CommunicationEventDispatcher`, membership deactivate                                             |
| Operational in-app events       | Partially implemented         | `bilty.created` via `OperationalNotificationBridge`; catalog seeded; most lifecycle hooks pending |
| Template management (Internal)  | Partial (read + store/update) | `CommunicationTemplateController`; preview/version UI pending                                     |
| Owner communication settings    | Implemented (basic)           | Sessionless company page + preferences save                                                       |
| Email / SMS / WhatsApp adapters | Sandbox implemented           | Mail + `Sandbox*` providers; live provider = external dependency                                  |
| Credit ledger + reserve         | Implemented & verified        | `CommunicationCreditService`, dispatch tests                                                      |
| Consent enforcement             | Implemented & verified        | `CommunicationConsentService` gate on dispatch; `CommunicationConsentEnforcementTest`             |
| Manual document share           | Partial                       | `DocumentShareDialog`, branch share/consent routes; not on all document views yet                 |
| Communication history on views  | Partial                       | Owner settings recent deliveries; per-document history pending                                    |
| Provider callbacks              | Partial                       | `CommunicationCallbackController`; signature auth pending                                         |
| Playwright certification        | Unverified                    | Not executed this pass                                                                            |
| Parallel focused testing        | Implemented                   | `CertificationFocused` suite + `composer test:certification-focused`                              |

**Focused parallel command (CI-compatible):**

```bash
composer test:certification-focused
# equivalent:
php artisan test --parallel --processes=8 --compact --testsuite=CertificationFocused
```

**Sequential fallback (local when parallel worker DB role lacks CREATE):**

```bash
php artisan test --compact --testsuite=CertificationFocused
```

Verified locally (sequential): **7 tests, 82 assertions** on PostgreSQL after `024c51c`.
