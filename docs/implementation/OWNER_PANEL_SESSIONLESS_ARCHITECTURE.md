# Owner Panel — sessionless company context

## Principle

Owner Panel administration resolves **Company** and **Branch** from **route model binding**, not `WorkspaceSession` (`workspace.company_id` / branch keys).

Operational Branch workspace session rules are unchanged.

## Root cause (User Manage deadlock)

`owner.users.show` lived under `management.company` at `/management/company/users/{membership}` while the global Users grid linked there **without** setting a management company session → redirect to company picker (“Select a company…”).

## Corrective pattern

Canonical explicit routes:

- `owner.companies.users.show` → `GET /management/companies/{company}/users/{membership}`
- `owner.companies.settings` → `GET /management/companies/{company}/settings`
- Matching `POST` routes for settings updates and membership mutations (`owner.companies.users.*`)

Global list URLs (`owner.users.all`) use query filters only — they do not write workspace session.

## Legacy session-scoped routes

`/management/company/*` routes under `management.company` remain for backward compatibility with existing tests and bookmarks. New UI and APIs must use `owner.companies.*` names.

## Pending audit surfaces

Migrate remaining session-only targets to explicit company routes:

- Subscription overview (`owner.subscription`)
- Company branches index (`owner.branches`)
- Company audit (`owner.audit`)
- Print Templates (to be added under `owner.companies.{company}.print-templates`)
- Notification settings (Phase 9)

## Verification

`tests/Feature/OwnerSessionlessUserManagementTest.php` — Manage User without `enterManagementCompany()`.