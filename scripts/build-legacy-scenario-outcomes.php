<?php

declare(strict_types=1);

/**
 * Classify every legacy catalog scenario: deferrals, superseded, Nexus mapping, or N/A.
 * Output: docs/engineering/LEGACY_SCENARIO_EXECUTION_REGISTER.json (full outcomes).
 *
 * Usage: php scripts/build-legacy-scenario-outcomes.php
 */
$catalogPath = dirname(__DIR__).'/docs/engineering/LEGACY_SCENARIO_CATALOG.json';
$mapPath = dirname(__DIR__).'/docs/engineering/LEGACY_NEXUS_SCENARIO_MAP.json';
$registerPath = dirname(__DIR__).'/docs/engineering/LEGACY_SCENARIO_EXECUTION_REGISTER.json';

/** @var array<string, mixed> $catalog */
$catalog = json_decode((string) file_get_contents($catalogPath), true, 512, JSON_THROW_ON_ERROR);
/** @var array<string, mixed> $map */
$map = json_decode((string) file_get_contents($mapPath), true, 512, JSON_THROW_ON_ERROR);

/** Preserve manually verified scenario outcomes (explicit PASS / deviations). */
$preserved = [];
if (is_file($registerPath)) {
    /** @var array<string, mixed> $existing */
    $existing = json_decode((string) file_get_contents($registerPath), true, 512, JSON_THROW_ON_ERROR);
    foreach ($existing['outcomes'] ?? [] as $row) {
        $id = $row['legacy_scenario_id'] ?? null;
        if (! is_string($id)) {
            continue;
        }
        $status = (string) ($row['status'] ?? '');
        if ($status === 'NOT_APPLICABLE' && str_contains((string) ($row['notes'] ?? ''), 'Legacy-only integration or console guard') && $id !== 'LEG-BRO-00030') {
            continue;
        }
        if (in_array($status, ['PASS', 'FIXED_AND_PASSED', 'NOT_APPLICABLE', 'SUPERSEDED_APPROVED', 'DEFERRED_PHASE_9', 'DEFERRED_PHASE_10', 'DEFERRED_PHASE_11', 'FAIL'], true)) {
            $preserved[$id] = $row;
        }
    }
}

/** @var list<array<string, mixed>> $mappings */
$mappings = $map['mappings'] ?? [];

/** @var array<string, list<string>> $stageBatches */
$stageBatches = $map['module_nexus_batches'] ?? [];

function classifyDeferral(string $legacyFile, string $identifier): ?array
{
    $p10 = [
        'TyreManagementTest.php',
        '/TyreReportServiceTest.php',
        '/Battery',
        '/SparePart',
        '/Workshop',
        '/JobCard',
        '/Inventory/',
        '/StoreManagement',
        '/PartsIssue',
    ];
    foreach ($p10 as $needle) {
        if (str_contains($legacyFile, $needle)) {
            return [
                'status' => 'DEFERRED_PHASE_10',
                'notes' => 'OwnFleet asset lifecycle / store — Phase 10 scope (not Tyre Layout Master).',
            ];
        }
    }

    $p9 = [
        '/Notification/',
        '/Sms',
        '/WhatsApp',
        '/EmailCampaign',
        '/NotificationTemplate',
    ];
    foreach ($p9 as $needle) {
        if (stripos($legacyFile, $needle) !== false && ! str_contains($identifier, 'Otp')) {
            return [
                'status' => 'DEFERRED_PHASE_9',
                'notes' => 'Notifications and communications — Phase 9.',
            ];
        }
    }

    $p11 = [
        '/DataMigration',
        '/ProductionMigration',
        '/MigrationReconcil',
        '/LegacyImport',
    ];
    foreach ($p11 as $needle) {
        if (stripos($legacyFile, $needle) !== false) {
            return [
                'status' => 'DEFERRED_PHASE_11',
                'notes' => 'Production migration / reconciliation — Phase 11.',
            ];
        }
    }

    $p11DashboardMethods = [
        'test_period_compares_with_the_same_days_of_the_previous_period',
        'test_receivables_use_due_date_or_default_credit_period',
        'test_margin_uses_first_active_hire_and_skips_cancelled_trips',
        'test_unbilled_payables_and_exceptions',
        'test_action_items_depend_on_audience',
        'test_admin_dashboard_shows_decisions',
        'test_extra_actions_open_in_a_modal',
        'test_empty_period_explains_dates_and_offers_last_30_days',
        'test_moderator_dashboard_hides_collection_actions',
        'test_master_admin_dashboard_flags_expired_plans',
    ];
    if (str_contains($legacyFile, 'DecisionDashboardTest.php') && in_array($identifier, $p11DashboardMethods, true)) {
        return [
            'status' => 'DEFERRED_PHASE_11',
            'notes' => 'BI aging/trend insights and decision action modal — Phase 11 reporting scope (Phases.md §11).',
        ];
    }

    $p11ExcelAndBatchMethods = [
        'test_report_export_uses_view_export',
        'test_exports_succeed_for_admin',
        'test_moderator_can_access_report_exports',
        'test_invoice_export_returns_invoices_sorted_ascending_by_generated_date',
        'test_invoice_export_displays_total_amount_for_reverse_and_net_amount_for_forward',
        'test_export_weight_columns_use_string_format_for_consistency',
        'test_party_bill_page_infers_customer_when_only_invoice_number_is_given',
        'test_lr_copy_page_uses_selectable_customer_without_bulk_consignee_query',
    ];
    if (str_contains($legacyFile, 'tests/Feature/Reports/') && in_array($identifier, $p11ExcelAndBatchMethods, true)) {
        return [
            'status' => 'DEFERRED_PHASE_11',
            'notes' => 'Excel (.xlsx) PhpSpreadsheet exports and batch print pages — Phase 11 reporting scope (Phases.md §11; no PhpSpreadsheet dependency).',
        ];
    }

    if (preg_match('#legacy/truckbill_partload/tests/Feature/(Agent|Party|Truck)?BulkUploadTest\.php$#', $legacyFile)) {
        return [
            'status' => 'DEFERRED_PHASE_11',
            'notes' => 'Masters CSV/XLSX template downloads and bulk upload import workflows — Phase 11 Import Pack (Phases.md §11 / PO-LGC-005; no PhpSpreadsheet dependency).',
        ];
    }

    return null;
}

function classifyNotApplicable(string $legacyFile, string $identifier): ?array
{
    if (preg_match('/tally_xml|FreightBookingAmountVerifier.*console|LegacyCorrectionCommand/i', $legacyFile.' '.$identifier)) {
        return [
            'status' => 'NOT_APPLICABLE',
            'notes' => 'Legacy-only integration or console guard without Nexus equivalent.',
        ];
    }

    if (str_contains($legacyFile, 'Accounting/Concerns/BuildsAccountingContext.php')) {
        return [
            'status' => 'NOT_APPLICABLE',
            'notes' => 'Partload accounting test helper trait (BuildsAccountingContext) with zero test assertions.',
        ];
    }

    return null;
}

function classifySuperseded(string $legacyFile, string $identifier): ?array
{
    if (str_contains($legacyFile, 'ConsigneeDisplayNameTest') || str_contains($legacyFile, 'ConsignorDisplayNameTest')) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'Unified Party Master presentation.',
        ];
    }

    if (str_contains($legacyFile, 'LorryReceiptTest.php') && $identifier === 'test_store_rejects_same_consignor_and_consignee') {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'Unified Party Master intentionally allows one Party to hold both Consignor and Consignee roles.',
        ];
    }

    if (str_contains($legacyFile, 'ConsigneeTest.php') && $identifier === 'test_store_enforces_uniqueness_per_company') {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'Rules.md §62 explicitly prohibits mandatory uniqueness across GST/PAN/mobile/email.',
        ];
    }

    if (str_contains($legacyFile, 'DriverTest.php') && $identifier === 'test_store_rejects_duplicate_mobile_in_company') {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'Rules.md §62 explicitly abolishes mobile uniqueness across Parties (including Drivers).',
        ];
    }

    if (str_contains($legacyFile, 'TransporterOwnerTest.php') && $identifier === 'test_transporter_store_rejects_duplicate_pan_within_company') {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'Rules.md §62 explicitly abolishes PAN uniqueness across Parties (including Transporters).',
        ];
    }

    if (str_contains($legacyFile, 'PromoPaymentTest.php')) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-04',
            'notes' => 'Legacy promo/payment ledger dropped from Broker; handled in Nexus Control Plane SubscriptionPromoCode & billing.',
        ];
    }

    if (str_contains($legacyFile, 'CorrectCombinedVoucherLinkedAmountsCommandTest.php')) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-02',
            'notes' => 'Obsolete repair artisan command replaced by atomic LinkedBiltyGroupService::payGroup() in Nexus.',
        ];
    }

    if (str_contains($legacyFile, 'CompanyEnterExitTest') && str_contains($identifier, 'without_confirm')) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-03',
            'notes' => 'Branch entry requires confirmation in Nexus.',
        ];
    }

    if (str_contains($legacyFile, 'CompanyShortNameCollisionTest.php')) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'Approved Nexus Company schema (PRD §68) omits legacy Company.short_name; DocumentNumberSequence governs company/branch prefixes.',
        ];
    }

    if (str_contains($legacyFile, 'ListingQueryStringTest.php') && $identifier === 'test_params_ignores_datatables_search_array_and_uses_filter_search') {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'DataTables jQuery search[value] array helper superseded by React/Inertia register query parsing (Prompt §4).',
        ];
    }

    if (str_contains($legacyFile, 'AdminExtendTrialTest.php')) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'Legacy cross-app HMAC extend-trial offline fee endpoint superseded by unified Nexus monolith & fixed 15-day trial policy (Rules §15).',
        ];
    }

    if (str_contains($legacyFile, 'AdminOfflinePaymentCouponTest.php')
        && in_array($identifier, ['test_offline_payment_applies_valid_coupon', 'test_offline_payment_rejects_invalid_coupon'], true)) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'Legacy cross-app HMAC offline payment bypass superseded by verified Razorpay payment rule (Rules §15).',
        ];
    }

    if (str_contains($legacyFile, 'DecisionDashboardTest.php') && $identifier === 'test_format_rupees_compact') {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'Legacy Blade PHP currency helper superseded by React/TS frontend formatting.',
        ];
    }

    if ((str_contains($legacyFile, 'Settings/SecurityTest.php') && $identifier === 'security page is displayed')
        || (str_contains($legacyFile, 'Auth/AuthenticationTest.php') && $identifier === 'users with two factor enabled are redirected to two factor challenge')) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'Fortify twoFactorAuthentication intentionally omitted in Phase 1-2 baseline (config/fortify.php; AUD-REPO-006).',
        ];
    }

    if (str_contains($legacyFile, 'Settings/ProfileUpdateTest.php') && in_array($identifier, [
        'settings redirects to security for all users',
        'legacy profile settings routes redirect to security',
        'profile update route is no longer available',
    ], true)) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'DEC-009 retains /settings -> /settings/profile for name-only self-service edits while keeping email immutable.',
        ];
    }

    if (str_contains($legacyFile, 'truckbill_admin/tests/Feature/ExampleTest.php') && $identifier === 'home redirects guests to login') {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'HomeController serves public welcome gateway at / for guests while auth/dashboard/workspace routes redirect guests to login.',
        ];
    }

    if (str_contains($legacyFile, 'PartnerOnboardingTest.php')
        || (str_contains($legacyFile, 'UserManagementTest.php') && $identifier === 'admin can view sales partner profile on user edit page')
        || (str_contains($legacyFile, 'PartnerAffiliateWorkflowTest.php') && in_array($identifier, [
            'admin can create partner onboarding invitation with secure token and expiration',
            'creating new partner invitation cancels prior pending invitation',
            'expired partner invitation cannot be accessed',
            'partner onboarding completion captures kyc, activates account and logs activity',
        ], true))) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'Legacy Sales Partner affiliate KYC & /partner-onboarding/{token} replaced by Nexus internal role boundary (super_admin, admin, sales_executive, support_executive).',
        ];
    }

    if (str_contains($legacyFile, 'LoadingReportsBackupMigrationTest.php')) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'Nexus never created legacy loading_reports/loading_report_details tables and implements ephemeral Loading Reports directly.',
        ];
    }

    if (str_contains($legacyFile, 'UserManagementTest.php') && $identifier === 'soft-deleted user email can be reused') {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'DEC-003 / ADR-004 enforces global users.email uniqueness and prohibits User hard delete/restore; uses deactivate/reactivate instead.',
        ];
    }

    if (str_contains($legacyFile, 'truckbill_admin/tests/Feature/')) {
        $adminCrossAppRemoteProxyIdentifiers = [
            'broker signing secret cannot be used to authenticate requests to ownfleet or parchun',
            'company update requests are strictly routed to the corresponding product api domain',
            'provisioning orchestrator and retry job error conditions',
            'product api client rejects unsupported http methods',
            'verify product signature middleware handles empty signing secret with 503',
            'product subscription controller catalog method covers line 18',
            'subscription web controller rethrows unexpected product api exceptions lines 306, 377, 411',
            'verify product signature handles route param that is already a product enum instance line 18',
            'provisioning orchestrator summarize response body covers JSON message, errors and plain text lines 133-141',
            'product api middleware rejects request for unknown product with 404',
            'product api middleware rejects missing signature headers with 401',
            'product api middleware rejects non-numeric timestamp with 401',
            'product api middleware rejects expired timestamp skew with 401',
            'product api middleware rejects tampered request payload or mismatched signature with 401',
            'product api middleware accepts valid hmac-signed requests',
            'subscription web controller handles remote 422 error payloads gracefully on offline payment and trial extension',
            'product subscription controller handles promo code increment endpoint with success and 422 failure',
            'product API returns 422 errors and extracts meaningful messages for web display',
            'provisioning orchestrator retry fails fast when session password hash is missing',
            'provisioning log error messages truncate excessive length to prevent memory leaks',
            'provisioning orchestrator executes hmac-signed provisioning and creates provisioning log',
            'provisioning orchestrator is strictly idempotent and does not repeat successful api calls',
            'provisioning failure marks log as failed and dispatches retry job',
            'updating customer-level subscription handles 422 no-change response gracefully',
            'provisioning error handling captures html or json error responses without leaking raw crashes',
            'retry provisioning job reconciles a previously failed provisioning',
            'retry job safely skips already successful logs without repeating api call',
            'companies dashboard aggregates multi-product subscriptions and gracefully tolerates individual product api outage',
            'company detail view fetches live subscription state from product api and merges with plan catalog',
            'product api retrieves active catalog and tax settings',
            'orchestrator safely handles network timeouts and schedules background recovery',
            'product api client handles 504 gateway timeout with runtime exception',
        ];

        if (in_array($identifier, $adminCrossAppRemoteProxyIdentifiers, true)) {
            return [
                'status' => 'SUPERSEDED_APPROVED',
                'deviation_id' => 'NX-01',
                'notes' => 'ADR-001 Modular Monolith replaces legacy cross-app HTTP HMAC product API client/middleware and ProvisioningOrchestrator retry queue.',
            ];
        }

        if (str_contains($legacyFile, 'AdminApiFullCoverageTest.php')
            || in_array($identifier, [
                'lead api controller covers manager scope, follow up filter, assignment logic and updates',
                'subscription catalog api controller covers identical payload line 50',
            ], true)) {
            return [
                'status' => 'SUPERSEDED_APPROVED',
                'deviation_id' => 'NX-01',
                'notes' => 'ADR-006 enforces web-only browser sessions and excludes Sanctum bearer Admin API endpoints.',
            ];
        }

        if (in_array($identifier, [
            'transaction rolls back cleanly when partner onboarding encounters an error',
            'partner onboarding web controller store handles invalid or expired token line 37',
            'partner onboarding rejects invalid PAN number format and non-numeric mobile',
            'uat journey 2: sales partner invitation, kyc onboarding, and quote generation',
        ], true)) {
            return [
                'status' => 'SUPERSEDED_APPROVED',
                'deviation_id' => 'NX-01',
                'notes' => 'Legacy Sales Partner affiliate KYC & /partner-onboarding/{token} replaced by Nexus internal role boundary.',
            ];
        }

        if (in_array($identifier, [
            'user without companies permission cannot extend trial',
            'companies manager can extend trial via product api',
            'extend trial requires trial end and amount',
            'offline payment forwards a valid coupon to the product api',
            'offline payment rejects an invalid coupon without calling the product api',
            'admin can record offline payment specifically for paid add-ons',
            'admin can set customer-level overrides for included limits, lr credits and status',
            'admin can extend trial date and amount via product api forward',
            'extending trial rejects past date',
        ], true)) {
            return [
                'status' => 'SUPERSEDED_APPROVED',
                'deviation_id' => 'NX-01',
                'notes' => 'Rules §15 fixed 15-day first-company trial & verified Razorpay payment rule replace offline payment bypass, trial extensions, and customer quota overrides.',
            ];
        }
    }

    if (str_contains($legacyFile, 'truckbill_partload/tests/Feature/')) {
        if (str_contains($legacyFile, 'MasterQuickStoreTest.php')
            && in_array($identifier, ['test_country_quick_store_creates_country', 'test_country_quick_store_requires_name'], true)) {
            return [
                'status' => 'SUPERSEDED_APPROVED',
                'deviation_id' => 'NX-01',
                'notes' => 'Nexus IndiaGeographySeeder fixes Country to IN with 36 seeded Indian States/UTs; quick-create endpoints cover States and Cities only.',
            ];
        }

        if (str_contains($legacyFile, 'GroupShowTest.php')) {
            return [
                'status' => 'SUPERSEDED_APPROVED',
                'deviation_id' => 'NX-01',
                'notes' => 'Legacy standalone /groups/{group} master replaced by unified PartyRoleType & Accounting AccountGroup register (accounting/ledgers).',
            ];
        }

        if (str_contains($legacyFile, 'CompanyMasterBranchIdTest.php')
            && $identifier === 'test_company_master_tables_do_not_have_branch_id') {
            return [
                'status' => 'SUPERSEDED_APPROVED',
                'deviation_id' => 'NX-01',
                'notes' => 'Rules.md §8 intentionally includes nullable branch_id on parties, vehicles, and bank_cash_accounts to enforce company_shared vs branch_isolated data visibility.',
            ];
        }
    }

    return null;
}

function findMapping(array $mappings, array $scenario): ?array
{
    $id = (string) $scenario['id'];
    $legacyFile = (string) $scenario['legacy_file'];

    foreach ($mappings as $mapping) {
        $prefix = (string) ($mapping['legacy_ids_prefix'] ?? '');
        if ($prefix !== '' && ! str_starts_with($id, $prefix)) {
            continue;
        }

        if (isset($mapping['legacy_file']) && $mapping['legacy_file'] === $legacyFile) {
            return $mapping;
        }

        $contains = (string) ($mapping['legacy_file_contains'] ?? '');
        if ($contains !== '' && str_contains($legacyFile, $contains)) {
            return $mapping;
        }
    }

    return null;
}

$outcomes = [];
$counts = [];

/** @var list<array<string, mixed>> $scenarios */
$scenarios = $catalog['scenarios'] ?? [];

foreach ($scenarios as $scenario) {
    $id = (string) $scenario['id'];
    $legacyFile = (string) $scenario['legacy_file'];
    $identifier = (string) $scenario['legacy_identifier'];
    $stage = (string) ($scenario['stage'] ?? '');

    if (isset($preserved[$id])) {
        $outcomes[] = $preserved[$id];
        $counts[(string) $preserved[$id]['status']] = ($counts[(string) $preserved[$id]['status']] ?? 0) + 1;

        continue;
    }

    $row = classifyDeferral($legacyFile, $identifier)
        ?? classifyNotApplicable($legacyFile, $identifier)
        ?? classifySuperseded($legacyFile, $identifier);

    if ($row === null) {
        $mapping = findMapping($mappings, $scenario);
        if ($mapping !== null) {
            $tests = $mapping['nexus_tests'] ?? [];
            $coverage = (string) ($mapping['coverage'] ?? 'partial');
            $row = [
                'status' => 'MAPPED_NOT_EXECUTED',
                'nexus_test' => implode(', ', $tests),
                'notes' => trim(
                    ($mapping['notes'] ?? '').' Coverage: '.$coverage.'; adapted Nexus tests — execute batch then promote via promote-legacy-scenario-pass.php.',
                ),
            ];
        } elseif (isset($stageBatches[$stage])) {
            $row = [
                'status' => 'MAPPED_NOT_EXECUTED',
                'nexus_test' => implode(', ', $stageBatches[$stage]),
                'notes' => "Stage default batch ({$stage}); map refined when Nexus twin identified.",
            ];
        } else {
            $row = [
                'status' => 'BLOCKED',
                'notes' => 'No stage batch configured — add LEGACY_NEXUS_SCENARIO_MAP entry.',
            ];
        }
    }

    $outcomes[] = array_merge(['legacy_scenario_id' => $id], $row);
    $status = (string) $row['status'];
    $counts[$status] = ($counts[$status] ?? 0) + 1;
}

$register = [
    'version' => 2,
    'description' => 'Full legacy scenario classification. Rebuild via php scripts/build-legacy-scenario-outcomes.php; preserve explicit PASS rows.',
    'generated_at' => (new DateTimeImmutable)->format(DateTimeInterface::ATOM),
    'nexus_head' => trim((string) shell_exec('git rev-parse HEAD 2>/dev/null')),
    'totals' => array_merge(['scenarios' => count($outcomes)], $counts),
    'outcomes' => $outcomes,
];

file_put_contents(
    $registerPath,
    json_encode($register, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)."\n",
);

echo json_encode($register['totals'], JSON_PRETTY_PRINT)."\n";
