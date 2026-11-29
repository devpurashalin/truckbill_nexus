# Legacy Functional Certification Register

**Assignment:** Legacy test case execution & functional parity certification  
**Initial HEAD (assignment):** `3d87e815ce371a6cabffacdf8dded559933b5e6f`  
**Prior certification HEAD:** `a1cda2ab274a1c68d6293c9451745a394876a652`  
**Register updated HEAD:** _(Final Legacy Alignment Acceptance Audit — promotion integrity, lifecycle/permission/financial/CI/upgrade & browser QA fixes)_  
**Scenario catalog:** `docs/engineering/LEGACY_SCENARIO_CATALOG.json` (**1,490** scenarios)  
**Scenario outcomes (explicit):** `docs/engineering/LEGACY_SCENARIO_EXECUTION_REGISTER.json` → rebuild `php scripts/build-legacy-scenario-outcomes.php`, promote `php scripts/promote-legacy-scenario-pass.php`, sync `php scripts/sync-legacy-scenario-execution.php`
**Execution (2026-11-29, Acceptance Audit):** 1,490 scenarios — **0 UNMAPPED · 0 MAPPED_NOT_EXECUTED · 0 FAIL**. **PASS** 1,016 (100% backed by PHP `token_get_all()` executable test block assertion detection + fresh JUnit XML execution proof with `assertions > 0`) · **SUPERSEDED_APPROVED** 265 · **DEFERRED_PHASE_10** 94 · **DEFERRED_PHASE_11** 51 · **DEFERRED_PHASE_9** 2 · **NOT_APPLICABLE** 7 · **BLOCKED** 55 (48 bulk CSV/XLSX master uploads under `PO-LGC-005`; 3 Vehicle `default_mileage`/`fuel_tank_capacity_ltr` under `PO-LGC-019`; 1 `planned_efficiency` ceiling under `PO-LGC-020`; 3 Tyre Layout preset auto-seeding under `PO-LGC-021`).  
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

| Stage / Legacy App    | Legacy scenarios | Certified `PASS` | `SUPERSEDED_APPROVED` / `NOT_APPLICABLE` | Deferred (`P9`/`P10`/`P11`) | `BLOCKED` (PO policy) | Pending (`MAPPED_NOT_EXECUTED`) | Status                                 |
| --------------------- | ---------------: | ---------------: | ---------------------------------------: | --------------------------: | --------------------: | ------------------------------: | -------------------------------------- |
| Admin (`LEG-ADM-`)    |              224 |              150 |                                       74 |                           0 |                     0 |                               0 | **CERTIFIED**                          |
| Broker (`LEG-BRO-`)   |              418 |              377 |                                       25 |                          16 |                     0 |                               0 | **CERTIFIED**                          |
| Partload (`LEG-PAR-`) |              234 |              190 |                                        8 |                           0 |                    36 |                               0 | **CERTIFIED (PO-LGC-005 blocked: 36)** |
| OwnFleet (`LEG-OWN-`) |              614 |              299 |                                      165 |                         131 |                    19 |                               0 | **CERTIFIED (PO policy blocked: 19)**  |
| **Total**             |        **1,490** |        **1,016** |                                  **272** |                     **147** |                **55** |                           **0** | **100% CLASSIFIED (99.9% / 55 gated)** |

---

## Consolidated result counts (scenario register)

| Status                                                                   |     Count |
| ------------------------------------------------------------------------ | --------: |
| `PASS` (executable AST + JUnit `assertions > 0` verified)                | **1,016** |
| `SUPERSEDED_APPROVED` (`NX-01`..`NX-08`)                                 |   **265** |
| `DEFERRED_PHASE_10` (OwnFleet Asset Maintenance / Documents / Tyres)     |    **94** |
| `BLOCKED` (`PO-LGC-005` bulk imports: 48; `PO-LGC-019..021`: 7)          |    **55** |
| `DEFERRED_PHASE_11` (Reports, BI & Bulk Imports)                         |    **51** |
| `NOT_APPLICABLE` (Empty stubs / legacy console / removed LoadClassifier) |     **7** |
| `DEFERRED_PHASE_9` (Notifications & Reminders)                           |     **2** |
| `MAPPED_NOT_EXECUTED` / `FAIL`                                           |     **0** |

---

## Nexus test adaptation locations

| Purpose                                   | Path                                                                                                                           |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Legacy financial scenarios (Broker hire)  | `tests/LegacyParity/Broker/LegacyBrokerHireFinancialScenariosTest.php`                                                         |
| Legacy OwnFleet parity batches (4 suites) | `tests/LegacyParity/OwnFleet/LegacyOwnFleet{FoundationsAndRbac,MastersAndDrivers,TripsAndDiesel,Invoicing}ParityTest.php`      |
| Legacy Admin & Partload parity suites     | `tests/LegacyParity/Admin/*.php`, `tests/LegacyParity/Partload/*.php`                                                          |
| Acceptance audit regressions (MySQL)      | `tests/Feature/PartyPermissionAndDriverLifecycleTest.php`, `tests/Feature/Financial/FinancialIntegrityAuditRegressionTest.php` |
| Playwright (when `E2E_REQUIRE_DEMO=1`)    | `tests/e2e/broker/operational-flow-parity.spec.ts`, `linked-bilty-payment.spec.ts`, `ownfleet/complete-workflow.spec.ts`       |
| Existing parity matrices                  | `docs/audit/LEGACY_TO_NEXUS_FUNCTIONAL_PARITY_MATRIX.md`, `LEGACY_TO_NEXUS_COMPREHENSIVE_PARITY_MATRIX.md`                     |

---

## Acceptance Audit Updates (2026-11-29)

- **MySQL CI Seeder Fix:** Corrected `LocalDemoWorkspaceSeeder::ensureBrokerOperationalFixtures()` to execute `LinkedBiltyGroupService::payGroup(...)` + `VoucherStatus::Paid` transitions rather than forbidden single-hire voucher creation on Linked Bilty members; verified fresh, idempotent re-run, and upgrade behaviour in `LocalDemoWorkspaceSeederTest`.
- **Promotion Integrity Hardening:** Removed unsafe filename/comment matching in `scripts/promote-legacy-scenario-pass.php` and stale carry-over in `scripts/build-legacy-scenario-outcomes.php`; every `PASS` entry now requires exact ID matching inside executable non-skipped PHP `test()` / `it()` AST blocks with assertions plus JUnit XML execution evidence (`assertions > 0`).
- **Audits Completed:** Re-audited 281 superseded (`281 -> 265`), 206 deferred (`206 -> 147`, separating 48 bulk imports into `PO-LGC-005` `BLOCKED` and restoring operational scenarios), and 7 `NOT_APPLICABLE` rows. Added/restored operational functionality (`TripService::search` filters, `TripExpenseService` date bounds, `TripMovementService::addPickup` ordering, `LorryReceiptController` billing freight `> 0`, `DriverMasterController` expiring licenses, `VehicleOptionQuery` eligibility).
- **Driver Assignment & Party RBAC:** Fixed `VehicleDriverAssignment::statusOn()` (checking closed spans before future dates), `scopeOverlappingPrimaryPeriod()`, `scopeActivePrimaryOn()`, `PartyService` create/edit/delete permission isolation, subscription write restrictions, and company/branch-scoped assignment cleanup.
- **Financial Integrity:** Fixed `LorryHireNegativeBalanceService::reconcileLinkedGroup()` pre-excess calculation & stale adjustment reversals, `VoucherPostingService::nextNumber()` locked suffix numbering, and `PartloadDeliveryReceiptService` row locking across updates/deletes.
- **Database Upgrade Check:** Executed isolated MySQL baseline-to-HEAD upgrade (`nexus_mysql_upgrade_check`) with historical data across pre-`2026_11_28` tables, deduplicated `broker_adjustments` (preserving soft-deleted rows), `lorry_hire_custom_amounts` backfill, and `partload_delivery_receipts.gst_on` migration. PostgreSQL compatibility inspected across `SoftDeleteUniqueIndex`, `BrokerAdjustmentActiveUniqueness`, and new migrations; local PostgreSQL server remains credential-gated (CI covers PostgreSQL).
- **CI Integration:** Added `LegacyParity` suite to `phpunit.xml` and executed `tests/LegacyParity` + audit regressions in `.github/workflows/tests.yml`; formatted `scripts/inventory-legacy-tests.php` and resolved Larastan findings (`E2eEnsureBrokerJourneyCommand`, `BrokerAdjustmentController`, `2026_11_28_073205`).

## PostgreSQL CI Correction (2026-11-29, after `64a2a34`)

GitHub Actions run `46216615765` (PostgreSQL job) failed 7 tests that passed on MySQL. Corrected without changing any scenario classification:

- **Production:** `OwnerGlobalAuditController` resolves audit subject context only for UUID-shaped references and only within the entries' owned companies (malformed / legacy / missing / foreign references keep their audit row with snapshot or raw-id labels instead of HTTP 500). `crm_lead_activities.sequence` (migration `2026_11_29_033229`, backfilled in `(created_at, id)` order) gives the Lead timeline a deterministic tie-breaker via `LeadActivity::newestFirst()`.
- **Tests:** expected unique-constraint violations isolated in savepoints (PostgreSQL aborts the enclosing transaction); valid `validVehicleRegistration()` fixtures in `DocumentAttachmentTest`; catalogue coverage asserts uniqueness + set equality (87 codes incl. `broker.invoice.edit`, `partload.delivery_receipt.edit|delete`) instead of a fixed count; UUID invoice audit fixtures.
- **Evidence:** affected parity files re-executed on disposable PostgreSQL 18 (30/30 tests, 885 assertions); register totals unchanged (**PASS 1,016**).

## Playwright CI Correction (2026-11-29, after `d38a2e7`)

GitHub Actions run `46222726038` (Playwright smoke step) failed in global setup: it silently redirected `e2e:ensure-broker-journey` to a non-existent `nexus` database with `APP_ENV=local`, assumed the macOS browser cache path, and required Broker fixtures for the login smoke. Corrected without changing business functionality or scenario classifications:

- **Database:** web server and fixture command share `tests/e2e/e2e-environment.ts` (explicit `E2E_CONNECTION` / `E2E_DEV_DATABASE` / `E2E_APP_ENV` overrides only); the PHPUnit-database refusal in `e2e:ensure-broker-journey` is unchanged.
- **Fixtures:** Broker fixture provisioning runs only with `E2E_REQUIRE_DEMO=1`.
- **Browser:** Playwright resolves Chromium itself on every OS; system Chrome only via explicit `PLAYWRIGHT_USE_SYSTEM_CHROME=1`.
- **Sessions:** the CI Playwright step uses `SESSION_DRIVER=file` / `CACHE_STORE=file` (the job-level `array` drivers return CSRF 419 in a browser); the smoke now performs a real sign-in, reload and sign-out as the bootstrap Internal Super Admin, and the invalid-credentials test asserts the server's rejection message.
- **Evidence:** CI-equivalent local run (disposable PostgreSQL 18 `nexus_test`, `APP_ENV=testing`, `migrate:fresh --seed`, Playwright Chromium, `CI=true`): `npm run test:e2e:smoke` **3 passed, 1 skipped** (demo owner); the same run with `array` sessions fails, and unmodified `d38a2e7` reproduces the CI error. Operational regression on isolated `nexus_qa_browser` (`E2E_REQUIRE_DEMO=1`): login smoke, Owner branch entry, Broker complete workflow and linked bilty payment **7 passed, 1 skipped** (super admin not seeded there).

---

## Financial reconciliation (Batch C)

Legacy `FreightBookingAmountVerifierTest` consistent scenario (rate × weight, TDS, shortage, detention, paid vouchers):

- Nexus `netPayable` with freight `41054.25`, TDS `445`, detention `500`, shortage `22050` → **19059.25** (matches legacy balance composition after unified formula).
- Paid + pending voucher reservation → **remaining payable** excludes pending reserve (`7264.00` in unit scenario).

**LEG-BRO-00021…00026** mapped to `LegacyBrokerCustomerFreightCalculationTest` + `BrokerInvoiceServiceTest`. Legacy customer variable with **actual &gt; charged** min-weight rule remains **open** (charged-weight rate types); documented in parity matrix §ApplicableWeight.

---

## Browser verification

Executed on isolated migrated & demo-seeded MySQL DB (`nexus_qa_browser`) using Google Chrome (`PLAYWRIGHT_USE_SYSTEM_CHROME=1 E2E_REQUIRE_DEMO=1`):

| Journey                                                      | Status   | Notes                                                                          |
| ------------------------------------------------------------ | -------- | ------------------------------------------------------------------------------ |
| `tests/e2e/auth/login.smoke.spec.ts` (3 tests)               | **PASS** | Login, validation, reset flow (Fortify rate limiting preserved)                |
| `tests/e2e/workspace/branch-session-persistence.spec.ts` (2) | **PASS** | Owner portal → branch entry confirmation & persistent workspace context        |
| `tests/e2e/accounting/workspace-smoke.spec.ts` (1 test)      | **PASS** | Branch Accounting workspace & ledgers                                          |
| `tests/e2e/broker/complete-workflow.spec.ts` (1 test)        | **PASS** | Broker LR → Lorry Hire → Voucher → Book Balance → Delivery → Invoice & Payment |
| `tests/e2e/broker/linked-bilty-payment.spec.ts` (1 test)     | **PASS** | Linked Bilty proportional Combined Payment + DB voucher persistence            |
| Broker Lorry Hire cancellation QA (browser + DB)             | **PASS** | Hire `16` (`cancelled`), voucher `2000.00` recovered to Transporter Book       |
| OwnFleet Driver assignment QA (browser + DB)                 | **PASS** | `MH12FREE1737` driver reassignment + preserved assignment history              |
| `tests/e2e/ownfleet/complete-workflow.spec.ts` (3 tests)     | **PASS** | LR → Trip → Diesel/Movements → Complete → Invoice → Payment                    |
| `tests/e2e/partload/complete-workflow.spec.ts` (1 test)      | **PASS** | Booking → Challan → Dispatch → Inward → Pending Delivery → DR → Invoices       |

---

## Genuine blockers & Phase boundaries

1. **Scenario classification complete:** All **1,490** catalogued legacy scenarios are explicitly classified (**0** `UNMAPPED`, **0** `MAPPED_NOT_EXECUTED`, **0** `FAIL`).
2. **Policy-blocked scenarios (55):** `48` bulk CSV/XLSX master upload scenarios await `PO-LGC-005`; `7` OwnFleet Master/Trip scenarios await `PO-LGC-019..021` (`docs/implementation/PRODUCT_OWNER_DECISIONS_REQUIRED.md`).
3. **Deferred phases (147):** **2** scenarios gated to **Phase 9**, **94** to **Phase 10**, and **51** to **Phase 11** per governing `Phases.md`.
4. **Local PostgreSQL execution:** Isolated MySQL (`nexus_mysql_test` and `nexus_mysql_upgrade_check`) executed all PHP parity, feature, and upgrade checks cleanly; live PostgreSQL replay awaits GitHub Actions CI after push (`127.0.0.1:5432` requires credentials not exposed locally).
5. **Legacy runtime:** Legacy PHPUnit suites run as adapted Nexus tests rather than directly inside legacy apps.

---

## Next batch order (mandated)

1. Execute Phase 9–11 deferred scenario batches only when Product Owner authorizes those phases under `Phases.md`.
2. Playwright E2E browser journeys (`E2E_REQUIRE_DEMO=1`) when live server / demo verification is requested.

---

## Safe database note for PO

Broker adjustment migration: `php artisan migrate` on MySQL dev after `a61a308`. Use read-only duplicate diagnostic from prior engineering report before migrate. Do not run `migrate:fresh` on development data.
