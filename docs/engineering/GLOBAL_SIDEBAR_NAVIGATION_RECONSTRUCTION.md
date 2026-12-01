# Global Sidebar Navigation Reconstruction

**Status:** Implemented (local)  
**Date:** 1 December 2026  
**Commit:** `c652cf6128aaf0fa62618284da598ce352e4395d`  
**Scope:** Branch Panel, Owner Panel, Internal Admin sidebars

## Authoritative configs

| Workspace      | Builder                                 | Consumer                                                  |
| -------------- | --------------------------------------- | --------------------------------------------------------- |
| Branch         | `resources/js/navigation/branch-nav.ts` | `app-sidebar.tsx` when Branch session / ops paths active  |
| Owner          | `resources/js/navigation/owner-nav.ts`  | Owner `/management` (and non-owner `/workspace` fallback) |
| Internal Admin | `resources/js/navigation/admin-nav.ts`  | Non-customer identities                                   |

Shared types / active matching / accordion expansion:

- `resources/js/navigation/types.ts`
- `resources/js/navigation/active.ts` (single most-specific active item; query-aware for Memo / POD and Accounting voucher types)
- `resources/js/navigation/use-nav-expansion.ts` (accordion: collapsed by default; one main + one nested open; active route restores open category; workspace/scope switch resets)
- Collapsible UI: `resources/js/components/nav-main.tsx`
- Hierarchy styles: `resources/js/navigation/nav-styles.ts` (parent 14px/600 + 18px icons; indented children 13px with guide line; nested third level 12px; active child uses TruckBill green accent + inset indicator; parent of active item is emphasized without duplicated fill)

## Business rules enforced

- Unified FTL Bilty; no Trip Create / Register / Active Trips nav.
- Partload category independent from FTL.
- Subscription + permission gated via existing `workspace.navigation` flags and internal permission codes.
- Only implemented destinations listed (no unfinished Fleet placeholders).
- Linked Bilties kept as route/historical access; removed from Branch sidebar per PO Operations — FTL list.
- Owner-exclusive administration not exposed in Branch Panel.

## Verification

- Frontend: `npm run check`, `npm run types:check`, `npm run build`
- Entitlement / activation Playwright label expectations updated for new titles (`Bilty`, `Lorry Hire`, `Driver Assignment`, `Challan`, `Tyre Layout`, `Transporter Book Balance`, `Customer Invoice`, `Customer Receipts`, `Memo / POD`, `Voucher Payments`, `FTL Reports`, master singular labels).
- Backend navigation flag matrix tests unchanged (assert `workspace.navigation.*`, not sidebar copy).
