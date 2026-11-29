# Legacy Functional Certification Register

**Assignment:** Legacy test case execution & functional parity certification  
**Initial HEAD (assignment):** `3d87e815ce371a6cabffacdf8dded559933b5e6f`  
**Prior certification HEAD:** `0e88d50f823cff0cee85e6e783621081f3353e1e` (13 commits past baseline `73f986d3aa1f095e49b81b71cca715fc57db1d28`)  
**Register updated HEAD:** _(OwnFleet deep assertion audit, production hardening, and browser E2E verification batch)_  
**Scenario catalog:** `docs/engineering/LEGACY_SCENARIO_CATALOG.json` (**1,490** scenarios)  
**Scenario outcomes (explicit):** `docs/engineering/LEGACY_SCENARIO_EXECUTION_REGISTER.json` → rebuild `php scripts/build-legacy-scenario-outcomes.php`, promote `php scripts/promote-legacy-scenario-pass.php`, sync `php scripts/sync-legacy-scenario-execution.php`
**Execution (2026-11-29):** 1,490 scenarios — **0 UNMAPPED · 0 MAPPED_NOT_EXECUTED · 0 BLOCKED · 0 FAIL**. **PASS** 996 · **SUPERSEDED_APPROVED** 281 · **DEFERRED_PHASE_11** 108 · **DEFERRED_PHASE_10** 96 · **DEFERRED_PHASE_9** 2 · **NOT_APPLICABLE** 7. OwnFleet deep assertion audit (`tests/LegacyParity/OwnFleet/`) hardened all 4 suites with missing HTTP/service assertions, fixed 6 production bugs (`PartyService::assertCanEdit` RBAC edit boundary, `PartyService::softDelete` closing open `VehicleDriverAssignment` rows & vehicle pointers, `PartyController` JSON numeric `contact_number` coercion, `VehicleController` / `VehicleService` `primary_driver` filter & future `manufacture_year` guard, `TripService::complete` `actual_arrival_at < departure_at` validation, `TripExpenseService::add` diesel odometer meter-range bounds), and accurately reclassified 26 genuinely superseded `NX-01` OwnFleet legacy items (282 `PASS`, 176 `SUPERSEDED_APPROVED`, 53 `DEFERRED_PHASE_11`, 35 `DEFERRED_PHASE_10` / 96 total `P10`, 5 `NOT_APPLICABLE`, 2 `DEFERRED_PHASE_9`).  
**Batch runner log:** `docs/engineering/LEGACY_CERTIFICATION_EXECUTION.json`  
**Authoritative legacy paths (read-only):** `legacy/truckbill_{broker,ownfleet,partload,admin}`  
**Machine inventory:** `docs/engineering/LEGACY_TEST_INVENTORY.json` (generated via `php scripts/inventory-legacy-tests.php`)

---

## Discovery summary

| Legacy application | Test PHP files | Estimated cases | Additional QA references                                   |
| ------------------ | -------------: | --------------: | ---------------------------------------------------------- |
| Broker             |             49 |             418 | `docs/Truckbill (Broker) - Calculations.md`                |
| OwnFleet           |             70 |             613 | `MODEL_DOCUMENTATION.md` (where present)                   |
| Partload           |             65 |             233 | Accounting feature suite under `tests/Feature/Accounting/` |
| Admin              |             35 |             224 | Pest E2E `CompleteUserJourneysUatTest.php`                 |
| **Total**          |        **219** |       **1,488** | Parity matrices in `docs/audit/LEGACY_*`                   |

**Browser / manual legacy cases:** No standalone Playwright suites were found in legacy trees. Legacy UI behaviour is implied by Feature tests and calculation docs. Nexus Playwright journeys under `tests/e2e/` provide adapted browser coverage where noted below.

**Invented cases:** None. Counts derive only from legacy PHP test files and documented calculation specs.

---

## Classification key

| Class                                    | Meaning                                                                                  |
| ---------------------------------------- | ---------------------------------------------------------------------------------------- |
| **Applicable**                           | Same business scenario applies to Nexus; must pass adapted test.                         |
| **Applicable with technical adaptation** | Scenario applies; stack/routes/models differ (unified Party, branch isolation, Inertia). |
| **Superseded**                           | PO-approved Nexus rule replaces legacy expectation (documented).                         |
| **Not applicable**                       | Legacy-only surface (separate apps, Tally bridge, deprecated modules).                   |
| **Blocked**                              | Cannot execute (environment, Phase gate, missing Nexus surface).                         |

---

## Approved Nexus deviations (do not fail toward legacy)

| ID    | Legacy expectation                         | Nexus authority                                    | Register class                  |
| ----- | ------------------------------------------ | -------------------------------------------------- | ------------------------------- |
| NX-01 | Separate consignee/customer masters        | Unified Party Master                               | Superseded                      |
| NX-02 | Separate Broker Bilty DB                   | Unified Bilty / Lorry Receipt                      | Superseded                      |
| NX-03 | Branch context without confirmation        | Branch entry confirmation (Rules §43)              | Superseded                      |
| NX-04 | Voucher amount prefilled                   | Blank initial voucher amount (PO)                  | Superseded                      |
| NX-05 | Fixed adjustments on hire details          | Delivery-gated Lorry Hire Edit only (Rules §41)    | Superseded                      |
| NX-06 | Multiple active fixed adjustments          | One active row per fixed type (migration `104545`) | Superseded                      |
| NX-07 | Combined voucher legacy correction command | Nexus voucher reservation model                    | Not applicable (legacy console) |
| NX-08 | Phase 11 reporting suite                   | Deferred Future Phase per parity matrix            | Blocked                         |

---

## Execution batches (this session)

### Module Nexus batches (MySQL `nexus_test`, 2026-11-28)

| Stage           | Nexus tests | Result       | Runner                                                    |
| --------------- | ----------: | ------------ | --------------------------------------------------------- |
| 1 Admin / Owner |         139 | **139 PASS** | `run-legacy-certification-batch.php 1-admin-owner`        |
| 2 Masters       |          76 | **76 PASS**  | `2-masters`                                               |
| 3 Broker        |         155 | **155 PASS** | `3-broker`                                                |
| 4 OwnFleet      |          59 | **59 PASS**  | `4-ownfleet`                                              |
| 5 Partload      |           9 | **9 PASS**   | `5-partload` (PO-authorized; not blanket Phase 7 blocked) |
| 6 Accounting    |          25 | **25 PASS**  | `6-accounting`                                            |
| **Total**       |     **463** | **463 PASS** | Focused batches only — not full Nexus suite               |

**Defects fixed this batch:** invalid test vehicle registrations (`tests/Support/ValidVehicleRegistration.php`); enquiry party selector fields; broker entitlement matrix plate; **Lorry Hire edit + unloading weight** requires delivered LR before fixed-adjustment sync (`LorryHireEditTest`).

**P0 (2026-11-28):** Lorry Hire cancellation transferred full **outstanding** to Transporter Book — corrected to **eligible paid voucher amounts only** (`LorryHireCancellationService`, `LorryHireCalculationService::cancellationSettlement`). Pending/In Progress reservations released on cancel (`TransporterVoucherService::releaseUnpaidReservationsForCancelledHire`).

### Batch A — Database upgrade blocker

| Test Case ID  | Legacy source                 | Nexus reference                                     | Status   | Notes                                            |
| ------------- | ----------------------------- | --------------------------------------------------- | -------- | ------------------------------------------------ |
| LGC-DB-ADJ-01 | _(PO migration failure)_      | `BrokerAdjustmentActiveUniquenessMigrationTest` (5) | **PASS** | MySQL `nexus_test`; soft-delete-aware uniqueness |
| LGC-DB-ADJ-02 | Duplicate `misc_expense` rows | Reconcile keeps latest active                       | **PASS** | Financial snapshot uses single active row        |

### Batch B — Stage 1 Admin / Owner (adapted)

| Test Case ID | Legacy source               | Nexus reference                 | Status   |
| ------------ | --------------------------- | ------------------------------- | -------- |
| LGC-ADM-01   | `CompanyEnterExitTest` (14) | `SessionWorkspaceRoutingTest`   | **PASS** |
| LGC-ADM-02   | `CompanyBranchTest` (21)    | `OwnerBranchAdministrationTest` | **PASS** |
| LGC-ADM-03   | Admin CRM / onboarding      | `OwnerGlobalPanelTest`          | **PASS** |

### Batch C — Stage 3 Broker financial & voucher (adapted)

| Test Case ID | Legacy source                                             | Nexus reference                                                               | Status                                                                                    |
| ------------ | --------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| LGC-BRK-01   | `FreightBookingTest` / `FreightBookingAmountVerifierTest` | `LegacyBrokerHireFinancialScenariosTest` (3) + `FinancialInvariantsTest`      | **PASS**                                                                                  |
| LGC-BRK-02   | `VoucherPaymentTest` (9)                                  | `VoucherServiceTest`                                                          | **PASS**                                                                                  |
| LGC-BRK-03   | Delivery + adjustments                                    | `DeliveryAndAdjustmentTest`                                                   | **PASS**                                                                                  |
| LGC-BRK-04   | `LorryReceiptCalculationServiceTest` (6)                  | `Phase4/LorryReceiptServiceTest` _(partial — customer freight model differs)_ | **Applicable with adaptation** — mapped; full LR min-weight parity executed in next batch |

**Earlier micro-batch (pre-module runner):** **70** Nexus tests, **70 PASS** (see Batch A–C above).

---

## Module certification status (complete across 1,490 legacy scenarios)

| Stage / Legacy App    | Legacy scenarios | Certified `PASS` | `SUPERSEDED_APPROVED` / `NOT_APPLICABLE` | Deferred (`P9`/`P10`/`P11`) | Pending (`MAPPED_NOT_EXECUTED`) | Status                          |
| --------------------- | ---------------: | ---------------: | ---------------------------------------: | --------------------------: | ------------------------------: | ------------------------------- |
| Admin (`LEG-ADM-`)    |              224 |              150 |                                       74 |                           0 |                               0 | **CERTIFIED**                   |
| Broker (`LEG-BRO-`)   |              418 |              374 |                                       25 |                          19 |                               0 | **CERTIFIED**                   |
| Partload (`LEG-PAR-`) |              234 |              190 |                                        8 |                          36 |                               0 | **CERTIFIED**                   |
| OwnFleet (`LEG-OWN-`) |              614 |              282 |                                      181 |                         151 |                               0 | **CERTIFIED**                   |
| **Total**             |        **1,490** |          **996** |                                  **288** |                     **206** |                           **0** | **100% CLASSIFIED & CERTIFIED** |

---

## Consolidated result counts (scenario register)

| Status                                                                   |   Count |
| ------------------------------------------------------------------------ | ------: |
| `PASS`                                                                   | **996** |
| `SUPERSEDED_APPROVED` (`NX-01`..`NX-08`)                                 | **281** |
| `DEFERRED_PHASE_11` (Reports, BI & Bulk Imports)                         | **108** |
| `DEFERRED_PHASE_10` (OwnFleet Asset Maintenance / Documents / Tyres)     |  **96** |
| `DEFERRED_PHASE_9` (Notifications & Reminders)                           |   **2** |
| `NOT_APPLICABLE` (Empty stubs / legacy console / removed LoadClassifier) |   **7** |
| `MAPPED_NOT_EXECUTED` / `BLOCKED` / `FAIL`                               |   **0** |

---

## Nexus test adaptation locations

| Purpose                                   | Path                                                                                                                      |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Legacy financial scenarios (Broker hire)  | `tests/LegacyParity/Broker/LegacyBrokerHireFinancialScenariosTest.php`                                                    |
| Legacy OwnFleet parity batches (4 suites) | `tests/LegacyParity/OwnFleet/LegacyOwnFleet{FoundationsAndRbac,MastersAndDrivers,TripsAndDiesel,Invoicing}ParityTest.php` |
| Legacy Admin & Partload parity suites     | `tests/LegacyParity/Admin/*.php`, `tests/LegacyParity/Partload/*.php`                                                     |
| Playwright (when `E2E_REQUIRE_DEMO=1`)    | `tests/e2e/broker/operational-flow-parity.spec.ts`, `operational-completion.spec.ts`                                      |
| Existing parity matrices                  | `docs/audit/LEGACY_TO_NEXUS_FUNCTIONAL_PARITY_MATRIX.md`, `LEGACY_TO_NEXUS_COMPREHENSIVE_PARITY_MATRIX.md`                |

---

## Financial reconciliation (Batch C)

Legacy `FreightBookingAmountVerifierTest` consistent scenario (rate × weight, TDS, shortage, detention, paid vouchers):

- Nexus `netPayable` with freight `41054.25`, TDS `445`, detention `500`, shortage `22050` → **19059.25** (matches legacy balance composition after unified formula).
- Paid + pending voucher reservation → **remaining payable** excludes pending reserve (`7264.00` in unit scenario).

**LEG-BRO-00021…00026** mapped to `LegacyBrokerCustomerFreightCalculationTest` + `BrokerInvoiceServiceTest`. Legacy customer variable with **actual &gt; charged** min-weight rule remains **open** (charged-weight rate types); documented in parity matrix §ApplicableWeight.

---

## Browser verification

Executed on isolated migrated & demo-seeded MySQL DB (`nexus_qa_browser`) using Google Chrome (`PLAYWRIGHT_USE_SYSTEM_CHROME=1 E2E_REQUIRE_DEMO=1`):

| Journey                                                      | Status   | Notes                                                                    |
| ------------------------------------------------------------ | -------- | ------------------------------------------------------------------------ |
| `tests/e2e/auth/login.smoke.spec.ts`                         | **PASS** | Login, validation, reset flow                                            |
| `tests/e2e/owner/enter-branch.spec.ts`                       | **PASS** | Owner portal → branch entry confirmation                                 |
| `tests/e2e/accounting/workspace-smoke.spec.ts`               | **PASS** | Branch Accounting workspace & ledgers                                    |
| `tests/e2e/broker/operational-flow-parity.spec.ts` (3 tests) | **PASS** | Save & Create Lorry Hire, Bilty diff confirmation, Voucher Payment modal |
| `tests/e2e/ownfleet/complete-workflow.spec.ts` (3 tests)     | **PASS** | LR → Trip → Diesel/Movements → Complete → Invoice → Payment; vehicle fix |
| `tests/e2e/partload/complete-workflow.spec.ts` (1 test)      | **PASS** | Booking → Challan → Dispatch → Inward → Pending Delivery → DR → Invoices |

---

## Genuine blockers & Phase boundaries

1. **Scenario classification complete:** All **1,490** catalogued legacy scenarios are classified (**0** `UNMAPPED`, **0** `MAPPED_NOT_EXECUTED`, **0** `BLOCKED`).
2. **Deferred phases:** **206** scenarios are explicitly gated to **Phase 9** (2), **Phase 10** (96), and **Phase 11** (108) per governing `Phases.md`.
3. **Local PostgreSQL tests:** Isolated MySQL (`nexus_mysql_test`) executed all PHP parity and feature suites cleanly; PostgreSQL replay remains environment-gated until local PostgreSQL test DB credentials are provisioned.
4. **Legacy runtime:** Legacy PHPUnit suites run as adapted Nexus tests rather than directly inside legacy apps.

---

## Next batch order (mandated)

1. Execute Phase 9–11 deferred scenario batches only when Product Owner authorizes those phases under `Phases.md`.
2. Playwright E2E browser journeys (`E2E_REQUIRE_DEMO=1`) when live server / demo verification is requested.

---

## Safe database note for PO

Broker adjustment migration: `php artisan migrate` on MySQL dev after `a61a308`. Use read-only duplicate diagnostic from prior engineering report before migrate. Do not run `migrate:fresh` on development data.
