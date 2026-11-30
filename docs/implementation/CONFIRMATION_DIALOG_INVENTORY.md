# Confirmation Dialog Inventory

Programme: Global Confirmation Dialog Standard (`docs/governing/Rules.md` §49, `docs/governing/Design.md` §3). Phase 1 delivers the shared foundation, this inventory and one reference migration (Broker / OwnFleet Bilty). Later phases migrate the remaining rows.

Paths are relative to `resources/js/`.

## Status legend

| Status                       | Meaning                                                                                                                                                                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Migrated (Phase 1 reference) | Workflow-specific layout on the `ConfirmationDialog` shell; fully conforms to §49                                                                                                                                               |
| Pending — legacy adapter     | Uses `FormConfirmationDialog`. Already inherits the shell (tone accent and icon, compact header and footer, focus handling, duplicate-submit guard, no dismissal while processing) but keeps a generic layout and legacy labels |
| Pending — raw dialog         | Hand-built `Dialog`; must move onto the shell                                                                                                                                                                                   |
| Pending — `window.confirm`   | Browser-native prompt; must move onto the shell                                                                                                                                                                                 |
| Pending — inline             | Inline checkbox or form confirmation on the page, not a dialog                                                                                                                                                                  |
| Gap — no confirmation        | Submitting surface with no confirmation; needs a PO decision on whether a confirmation is required                                                                                                                              |

Layout types: **Fields** (flat label/value list), **Sections** (grouped fields), **Table** (line items), **Changes** (previous/revised comparison), **Workflow** (purpose-built layout), **Prompt** (text and buttons only).

## Summary

| Area                                                     | Dialog confirmations | Migrated | Pending |   Gaps |
| -------------------------------------------------------- | -------------------: | -------: | ------: | -----: |
| A. Broker Bilty / Linked Bilty / Payee / Lorry Hire      |                   13 |        3 |      10 |      0 |
| B. Payments / Vouchers / Receipts / Invoices / Memo-POD  |                   11 |        1 |      10 |      4 |
| C. OwnFleet                                              |                    6 |        0 |       6 |      0 |
| D. Partload                                              |                    4 |        0 |       4 |      6 |
| E. Accounting                                            |                    1 |        0 |       1 |      3 |
| F. Masters                                               |                   12 |        0 |      12 |      2 |
| G. Admin / Company / Branch / Users / Subscription / CRM |                   17 |        0 |      17 |     10 |
| H. Generic delete / cancel / status                      |                    2 |        0 |       2 |      0 |
| **Total**                                                |               **65** |    **3** |  **62** | **25** |

## A. Broker Bilty / Linked Bilty / Payee / Lorry Hire

| #   | File                                                               | Component                 | Operation                                           | Current layout                  | Data shown                                                                                                | Status                       |
| --- | ------------------------------------------------------------------ | ------------------------- | --------------------------------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------- |
| A1  | `pages/branch/lorry-receipts/lr-form.tsx`                          | `BiltyConfirmationDialog` | Broker Bilty create (+ Save & Create Lorry Hire)    | Workflow, xl                    | Bilty, Vehicle & Payee (Pay To, Payee, TDS, PAN, declaration), parties, route, goods table, summary cards | Migrated (Phase 1 reference) |
| A2  | `pages/branch/lorry-receipts/lr-form.tsx`                          | `BiltyConfirmationDialog` | OwnFleet Bilty create (+ Save & Manage Expenses)    | Workflow, xl                    | Bilty, Vehicle & Driver, parties, route, goods table, summary cards, Trip Planning (Planned)              | Migrated (Phase 1 reference) |
| A3  | `pages/branch/lorry-receipts/lr-form.tsx`                          | `BiltyConfirmationDialog` | Bilty edit (Broker and OwnFleet)                    | Changes, large                  | Identification grid, Field / Previous / Revised (no edit remark on this form)                             | Migrated (Phase 1 reference) |
| A4  | `pages/branch/lorry-receipts/lr-form.tsx`                          | raw `Dialog`              | Switch Truck?                                       | Prompt                          | Current and new truck                                                                                     | Pending — raw dialog         |
| A5  | `components/lorry-receipts/payee-confirmation-dialog.tsx`          | `FormConfirmationDialog`  | Pay To confirmation (+ Update declaration)          | Sections, large                 | Payee profile, tax, bank (freight-gated), book balance                                                    | Pending — legacy adapter     |
| A6  | `components/broker/linked-bilty-form.tsx`                          | `FormConfirmationDialog`  | Linked Bilty create / edit                          | Sections / Changes + remark, xl | Group, Bilties, goods, payee                                                                              | Pending — legacy adapter     |
| A7  | `components/broker/linked-bilty-form.tsx`                          | `FormConfirmationDialog`  | Change Market Vehicle?                              | Prompt                          | Current and new vehicle                                                                                   | Pending — legacy adapter     |
| A8  | `pages/broker/lorry-hires/lorry-hire-form.tsx`                     | `FormConfirmationDialog`  | Lorry Hire create (+ Create & Record Voucher)       | Sections                        | Hire charges, TDS, net payable                                                                            | Pending — legacy adapter     |
| A9  | `pages/broker/lorry-hires/lorry-hire-form.tsx`                     | `FormConfirmationDialog`  | Lorry Hire edit                                     | Changes + sections + remark     | Revised charges and adjustments                                                                           | Pending — legacy adapter     |
| A10 | `pages/broker/lorry-hires/show.tsx`                                | `FormConfirmationDialog`  | Cancel Lorry Hire                                   | Fields (destructive) + remark   | Hire identification, amounts                                                                              | Pending — legacy adapter     |
| A11 | `pages/broker/lorry-hires/components/hire-edit-mark-delivered.tsx` | raw `Dialog`              | Unsaved changes before Mark Delivered               | Prompt                          | Warning text                                                                                              | Pending — raw dialog         |
| A12 | `pages/branch/lorry-receipts/index.tsx`                            | raw `Dialog`              | Cancel Bilty / Delete Pending Bilty / status change | Prompt + remark                 | Bilty number, status                                                                                      | Pending — raw dialog         |
| A13 | `pages/branch/lorry-receipts/show.tsx`                             | raw `Dialog`              | Bilty status change                                 | Prompt                          | Current and next status                                                                                   | Pending — raw dialog         |

## B. Payments / Vouchers / Receipts / Invoices / Delivery and Memo-POD

| #   | File                                            | Component                | Operation                                                | Current layout   | Data shown                         | Status                   |
| --- | ----------------------------------------------- | ------------------------ | -------------------------------------------------------- | ---------------- | ---------------------------------- | ------------------------ |
| B1  | `components/broker/voucher-payment-dialog.tsx`  | `FormConfirmationDialog` | Record voucher payment (lorry-hires index / show)        | Fields           | Hire, amount, mode, account        | Pending — legacy adapter |
| B2  | `components/broker/combined-payment-dialog.tsx` | `FormConfirmationDialog` | Record combined payment                                  | Table, xl        | Hires, allocated amounts, totals   | Pending — legacy adapter |
| B3  | `pages/broker/linked-bilties/show.tsx`          | `FormConfirmationDialog` | Combined payment status transition                       | Changes          | Payment, current and next status   | Pending — legacy adapter |
| B4  | `pages/broker/vouchers/edit.tsx`                | `FormConfirmationDialog` | Voucher edit                                             | Fields           | Voucher amount, mode, status       | Pending — legacy adapter |
| B5  | `components/broker/book-balance-dialog.tsx`     | `FormConfirmationDialog` | Book balance transaction (parties, transporter balances) | Fields           | Party, amount, direction, balance  | Pending — legacy adapter |
| B6  | `components/broker/memo-pod-dialog.tsx`         | `FormConfirmationDialog` | Assign Memo / POD (single / bulk; optional deliver)      | Table, xl        | Bilties, memo number, memo date    | Pending — legacy adapter |
| B7  | `pages/broker/invoices/create.tsx`              | `FormConfirmationDialog` | Issue customer invoice                                   | Sections + table | Customer, Bilties, GST, total      | Pending — legacy adapter |
| B8  | `pages/broker/invoices/custom-create.tsx`       | `FormConfirmationDialog` | Custom invoice create                                    | Sections + table | Customer, lines, GST, total        | Pending — legacy adapter |
| B9  | `pages/broker/invoices/edit.tsx`                | `FormConfirmationDialog` | Invoice edit                                             | Changes          | Revised lines and totals           | Pending — legacy adapter |
| B10 | `pages/broker/invoices/show.tsx`                | `FormConfirmationDialog` | Record customer receipt                                  | Fields           | Invoice, amount, mode, outstanding | Pending — legacy adapter |
| B11 | `components/broker/mark-delivered-dialog.tsx`   | `ConfirmationDialog`     | Mark as Delivered (POD / Memo available?)                | Prompt, medium   | Bilty number, three choices        | Migrated                 |

Gaps (no confirmation): `pages/broker/daily-payments/`, `pages/branch/trip-invoices/` (create, consolidate, edit charges, show), `components/broker/freight-adjustment-entry.tsx`, and the broker voucher index/show status actions.

## C. OwnFleet

| #   | File                                                     | Component        | Operation                             | Current layout | Data shown           | Status                     |
| --- | -------------------------------------------------------- | ---------------- | ------------------------------------- | -------------- | -------------------- | -------------------------- |
| C1  | `pages/branch/trips/expenses.tsx`                        | raw `Dialog`     | Trip status change (Mark In Progress) | Prompt         | Trip, next status    | Pending — raw dialog       |
| C2  | `pages/branch/trips/multi-point.tsx`                     | `window.confirm` | Remove pickup / Remove drop           | Prompt         | Text only            | Pending — `window.confirm` |
| C3  | `pages/branch/trips/show.tsx`                            | `window.confirm` | Remove pickup / Remove drop           | Prompt         | Text only            | Pending — `window.confirm` |
| C4  | `pages/branch/masters/vehicle-drivers/index.tsx`         | raw `Dialog`     | Remove Primary Driver                 | Prompt         | Vehicle, driver      | Pending — raw dialog       |
| C5  | `pages/branch/masters/vehicle-drivers/index.tsx`         | raw `Dialog`     | Mark Attendance Exception             | Prompt + form  | Driver, date, reason | Pending — raw dialog       |
| C6  | `components/masters/vehicle-driver-assignment-modal.tsx` | raw `Dialog`     | Assign driver / Remove Primary Driver | Prompt + form  | Vehicle, driver      | Pending — raw dialog       |

The OwnFleet Bilty create and edit confirmations are A2 and A3.

## D. Partload

| #   | File                                             | Component    | Operation              | Current layout  | Data shown            | Status               |
| --- | ------------------------------------------------ | ------------ | ---------------------- | --------------- | --------------------- | -------------------- |
| D1  | `pages/partload/bilties/partload-bilty-form.tsx` | raw `Dialog` | Confirm Partload Bilty | Fields          | Bilty, goods, freight | Pending — raw dialog |
| D2  | `pages/partload/bilties/index.tsx`               | raw `Dialog` | Cancel Partload Bilty  | Prompt + remark | Bilty number          | Pending — raw dialog |
| D3  | `pages/partload/bilties/index.tsx`               | raw `Dialog` | Delete Partload Bilty  | Prompt          | Bilty number          | Pending — raw dialog |
| D4  | `pages/partload/bilties/show.tsx`                | raw `Dialog` | Cancel Partload Bilty  | Prompt + remark | Bilty number          | Pending — raw dialog |

Gaps (no confirmation): `pages/partload/challans/`, `pages/partload/main-challans/`, `pages/partload/delivery-receipts/`, `pages/partload/inwards/`, `pages/partload/loading-reports/`, `pages/branch/partload/` invoices.

## E. Accounting

| #   | File                              | Component   | Operation                       | Current layout | Data shown          | Status           |
| --- | --------------------------------- | ----------- | ------------------------------- | -------------- | ------------------- | ---------------- |
| E1  | `pages/accounting/activation.tsx` | inline form | Accounting cutover confirmation | Inline         | Cutover date, terms | Pending — inline |

Gaps (no confirmation): `pages/accounting/vouchers/` (create, show), `pages/accounting/fund-transfers/`, `pages/accounting/opening-balances/`.

## F. Masters

| #   | File                                                    | Component                | Operation                        | Current layout                         | Data shown                     | Status                   |
| --- | ------------------------------------------------------- | ------------------------ | -------------------------------- | -------------------------------------- | ------------------------------ | ------------------------ |
| F1  | `pages/branch/masters/parties/form.tsx`                 | `FormConfirmationDialog` | Party create / edit              | Sections / Changes + warnings + remark | Roles, tax, TDS, bank          | Pending — legacy adapter |
| F2  | `pages/branch/masters/stations/form.tsx`                | `FormConfirmationDialog` | Station create / edit            | Fields                                 | Station, city, state           | Pending — legacy adapter |
| F3  | `components/masters/quick-create-party-sheet.tsx`       | `FormConfirmationDialog` | Quick-create Party               | Fields + TDS warnings                  | Party, roles, PAN              | Pending — legacy adapter |
| F4  | `components/masters/quick-create-vehicle-sheet.tsx`     | `FormConfirmationDialog` | Quick-create Vehicle             | Fields                                 | Registration, ownership, owner | Pending — legacy adapter |
| F5  | `components/masters/quick-create-station-sheet.tsx`     | `FormConfirmationDialog` | Quick-create Station             | Fields                                 | Station, city                  | Pending — legacy adapter |
| F6  | `components/masters/quick-create-bank-cash-sheet.tsx`   | `FormConfirmationDialog` | Quick-create Bank / Cash account | Fields                                 | Account kind, name, bank       | Pending — legacy adapter |
| F7  | `components/masters/quick-create-catalogue-sheet.tsx`   | `FormConfirmationDialog` | Quick-create catalogue item      | Fields                                 | Catalogue type, name           | Pending — legacy adapter |
| F8  | `components/masters/edit-owner-catalogue-sheet.tsx`     | `FormConfirmationDialog` | Edit owner catalogue item        | Changes                                | Revised name                   | Pending — legacy adapter |
| F9  | `components/masters/quick-create-tyre-layout-sheet.tsx` | `FormConfirmationDialog` | Quick-create tyre layout         | Fields                                 | Axles, tyres                   | Pending — legacy adapter |
| F10 | `components/masters/edit-tyre-layout-sheet.tsx`         | `FormConfirmationDialog` | Edit tyre layout                 | Changes                                | Revised axles and tyres        | Pending — legacy adapter |
| F11 | `components/geography/quick-create-state-sheet.tsx`     | `FormConfirmationDialog` | Quick-create State               | Fields                                 | State name, code               | Pending — legacy adapter |
| F12 | `components/geography/quick-create-city-sheet.tsx`      | `FormConfirmationDialog` | Quick-create City                | Fields                                 | City, state                    | Pending — legacy adapter |

Gaps (no confirmation): `pages/branch/masters/vehicles/form.tsx`, `pages/branch/masters/bank-cash/form.tsx`.

## G. Admin / Company / Branch / Users / Roles / Subscription / CRM / Owner portal

| #   | File                                                        | Component                | Operation                                                                               | Current layout                | Data shown                | Status                   |
| --- | ----------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------- | ----------------------------- | ------------------------- | ------------------------ |
| G1  | `pages/admin/subscription-catalogue.tsx`                    | `FormConfirmationDialog` | Subscription GST rate edit                                                              | Changes                       | Previous and revised rate | Pending — legacy adapter |
| G2  | `pages/admin/subscription-catalogue.tsx`                    | raw `Dialog`             | Catalogue "Confirm changes" review                                                      | Fields                        | Revised prices            | Pending — raw dialog     |
| G3  | `pages/admin/subscription-promo-codes.tsx`                  | `FormConfirmationDialog` | Remove promo code                                                                       | Fields (destructive) + remark | Code, discount            | Pending — legacy adapter |
| G4  | `pages/admin/subscription-promo-codes.tsx`                  | raw `Dialog`             | Add / edit promo code                                                                   | Form                          | Code, discount, validity  | Pending — raw dialog     |
| G5  | `pages/admin/subscription-invoice-show.tsx`                 | `FormConfirmationDialog` | Approve subscription invoice                                                            | Sections, large               | Invoice, amounts, GST     | Pending — legacy adapter |
| G6  | `pages/admin/billing-profiles/form.tsx`                     | `FormConfirmationDialog` | Billing profile create / edit                                                           | Changes + remark              | Legal entity, GSTIN, bank | Pending — legacy adapter |
| G7  | `pages/admin/billing-profiles/index.tsx`                    | raw `Dialog`             | Activate / deactivate billing profile                                                   | Prompt                        | Profile name              | Pending — raw dialog     |
| G8  | `pages/admin/billing-profiles/show.tsx`                     | raw `Dialog`             | Activate / deactivate billing profile                                                   | Prompt                        | Profile name              | Pending — raw dialog     |
| G9  | `pages/admin/crm/leads/show.tsx`                            | raw `Dialog`             | Add lead note                                                                           | Form                          | Note                      | Pending — raw dialog     |
| G10 | `pages/admin/crm/leads/show.tsx`                            | raw `Dialog`             | Delete lead                                                                             | Prompt                        | Lead name                 | Pending — raw dialog     |
| G11 | `pages/admin/companies/show.tsx`                            | inline checkbox          | Company lifecycle change / ownership transfer                                           | Inline                        | Company, next state       | Pending — inline         |
| G12 | `pages/admin/identities/show.tsx`                           | inline checkbox          | Identity lifecycle action                                                               | Inline                        | Identity, action          | Pending — inline         |
| G13 | `pages/owner/branches/create.tsx`                           | `FormConfirmationDialog` | Branch create                                                                           | Fields                        | Branch details            | Pending — legacy adapter |
| G14 | `pages/owner/branches/show.tsx`                             | `FormConfirmationDialog` | Branch edit                                                                             | Changes                       | Revised branch details    | Pending — legacy adapter |
| G15 | `components/workspace/branch-entry-confirmation-dialog.tsx` | `FormConfirmationDialog` | Enter branch workspace (select-branch, branch enter controls, workspace context action) | Fields, compact               | Company, branch           | Pending — legacy adapter |
| G16 | `pages/branch/enquiries/create.tsx`                         | `FormConfirmationDialog` | Enquiry create                                                                          | Sections                      | Customer, route, goods    | Pending — legacy adapter |
| G17 | `pages/branch/enquiries/show.tsx`                           | `FormConfirmationDialog` | Enquiry edit                                                                            | Changes                       | Revised enquiry fields    | Pending — legacy adapter |

Gaps (no confirmation): `pages/admin/roles/edit.tsx`, `components/admin/role-matrix-panel.tsx`, `pages/admin/gst-rates.tsx`, `pages/admin/tds-rules.tsx`, `pages/admin/cities.tsx`, `pages/admin/states.tsx`, `pages/admin/internal-users/`, `pages/owner/users/`, owner subscription checkout, `pages/admin/crm/` lead create / edit and tickets.

## H. Generic delete / cancel / status

| #   | File                                                | Component                                            | Operation                                                                                                                                                                                                       | Current layout                | Data shown            | Status                   |
| --- | --------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | --------------------- | ------------------------ |
| H1  | `components/masters/master-audit-remark-dialog.tsx` | `MasterAuditRemarkDialog` → `FormConfirmationDialog` | Delete / deactivate master record with remark. Used by `master-record-actions` (bank-cash, stations, vehicles show) and the parties, catalogue-type, catalogues, tyre-layouts, drivers and stations index pages | Fields (destructive) + remark | Record identification | Pending — legacy adapter |
| H2  | `components/masters/document-drawer.tsx`            | `MasterAuditRemarkDialog`                            | Delete document                                                                                                                                                                                                 | Fields (destructive) + remark | Document name         | Pending — legacy adapter |

## Phase 1 reference notes

- `lr-form.tsx` now builds a typed `BiltyConfirmationReview` instead of generic field sections. Dates show DD-MM-YYYY, Trip Type shows its label rather than the raw enum, and freight, additional charge amounts, the diesel budget and the driver advance are omitted when the viewer lacks freight visibility.
- The dialog stays open while the save is processing and on validation failure, listing server errors in the dialog. It closes on success.
- The Truck is immutable on edit, so it is no longer listed as a change. The server now validates Pay To against the persisted vehicle (`LorryReceiptService::update`). Previously a Broker market Bilty edit with Pay To failed with "Pay To applies only to market vehicles." because the locked Truck field is not submitted.
- Evidence: `tests/e2e/broker/confirmation-dialog-foundation.spec.ts` (run with `E2E_REQUIRE_DEMO=1`), screenshots in `storage/visual-certification/confirmations/` at 1280×800, 1366×768, 1440×900 and 1920×1080. Pest regression: `tests/Feature/UnifiedBiltyReconstructionTest.php`.
