# Owner Panel — sessionless company context

## Principle

Owner Panel administration resolves **Company** and **Branch** from **route model binding**, not `WorkspaceSession` (`workspace.company_id` / branch keys).

Operational Branch workspace session rules are unchanged.

## Canonical explicit routes (`owner.companies.*`)

| Surface            | Route name                      | Pattern                                            |
| ------------------ | ------------------------------- | -------------------------------------------------- |
| Settings           | `owner.companies.settings`      | `/management/companies/{company}/settings`         |
| Users (membership) | `owner.companies.users.*`       | `/management/companies/{company}/users/...`        |
| Branches           | `owner.companies.branches.*`    | `/management/companies/{company}/branches/...`     |
| Subscription       | `owner.companies.subscription*` | `/management/companies/{company}/subscription/...` |
| Audit              | `owner.companies.audit`         | redirects to `owner.audit.all?company=`            |

Global lists (`owner.users.all`, `owner.branches.all`, `owner.subscriptions.index`) use query filters only — they do not write workspace session.

## Legacy session-scoped routes

`/management/company/*` and `/management/subscription/*` under `management.company` remain for backward compatibility. New navigation and presenters must use `owner.companies.*`.

## Navigation

`resources/js/navigation/owner-nav.ts` no longer gates Configuration or subscription children on `hasActiveCompany`.

## Pending

- Print Templates (`owner.companies.{company}.print-templates`)
- User-centric workspace (`/management/users/{user}`)
- Notification settings (Phase 9)

## Verification

- `tests/Feature/OwnerSessionlessUserManagementTest.php`
- `tests/Feature/OwnerSessionlessPanelTest.php`
- `tests/Feature/OwnerPanelManagementTest.php` (legacy session paths + explicit URLs)
