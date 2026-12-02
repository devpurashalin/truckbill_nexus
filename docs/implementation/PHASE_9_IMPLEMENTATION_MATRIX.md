# Phase 9 implementation matrix

**Status:** In progress — see commit series on `main` after `2aae896`. This matrix reflects verified local implementation, not PO final certification.

| Requirement                      | Status                     | Evidence                                                                        |
| -------------------------------- | -------------------------- | ------------------------------------------------------------------------------- |
| Notification DB foundation       | Implemented & verified     | Migration `2026_12_02_174505_*`                                                 |
| In-app centre                    | Implemented & verified     | `NotificationCentreController`, `tests/Feature/InAppNotificationCentreTest.php` |
| Notification bell (all shells)   | Implemented & verified     | `notification-bell.tsx` + `AppTopbar`                                           |
| After-commit event dispatch      | Implemented & verified     | `CommunicationEventDispatcher`, membership deactivate hook                      |
| Template management (Internal)   | Implemented & verified     | `CommunicationTemplateController`, admin index UI                               |
| Owner communication settings     | Implemented & verified     | `OwnerCommunicationSettingsController`                                          |
| Email adapter                    | Implemented (sandbox Mail) | `EmailCommunicationProvider`                                                    |
| SMS / WhatsApp adapters          | Implemented (sandbox)      | `Sandbox*CommunicationProvider`                                                 |
| Credit ledger + atomic reserve   | Implemented & verified     | `CommunicationCreditService`, `CommunicationDispatchAndCreditTest`              |
| Provider callbacks               | Partial                    | `CommunicationCallbackController` (deterministic; live signature Pending)       |
| Manual document share UI         | Missing                    | Provider/dispatch ready; UI batch deferred                                      |
| Consent enforcement in dispatch  | Partial                    | `communication_consents` table + model; enforcement hook pending                |
| Full operational event coverage  | Partial                    | Membership deactivate wired; domain catalog seeded                              |
| Playwright browser certification | Unverified                 | Requires local browser pass                                                     |
| Live Meta / DLT providers        | External dependency        | Sandbox adapters only                                                           |

Parallel verification command (focused):

```bash
php artisan test --parallel --processes=8 --compact \
  tests/Feature/CommunicationDispatchAndCreditTest.php \
  tests/Feature/InAppNotificationCentreTest.php \
  tests/Feature/OwnerPrintTemplateConfigurationTest.php \
  tests/Feature/OwnerSessionlessUserManagementTest.php
```
