<?php

declare(strict_types=1);

/**
 * Classify every legacy catalog scenario: deferrals, N/A, approved governing deviations,
 * pending PO policy blocks, or Nexus mapping.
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

/** Always start mapped outcomes clean; PASS requires verified JUnit execution via promote-legacy-scenario-pass.php. */
$preserved = [];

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
                'notes' => 'OwnFleet asset lifecycle / store — Phase 10 scope (Phases.md §10, not Tyre Layout Master).',
            ];
        }
    }

    if (str_contains($legacyFile, 'truckbill_ownfleet/tests/Feature/Api/BulkUploadTest.php')
        && str_contains($identifier, 'tyres_')) {
        return [
            'status' => 'DEFERRED_PHASE_10',
            'notes' => 'Tyre asset CSV template/bulk upload — Phase 10 OwnFleet Asset Management (Phases.md §10).',
        ];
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
                'notes' => 'Notifications and communications — Phase 9 (Phases.md §9).',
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
                'notes' => 'Production migration / reconciliation — Phase 11 (Phases.md §11).',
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

    // Only genuine PhpSpreadsheet .xlsx exports belong in Phase 11; operational invoice/LR lookup (00322/00323) stays active.
    $p11ExcelReportExports = [
        'test_report_export_uses_view_export',
        'test_exports_succeed_for_admin',
        'test_moderator_can_access_report_exports',
        'test_invoice_export_returns_invoices_sorted_ascending_by_generated_date',
        'test_invoice_export_displays_total_amount_for_reverse_and_net_amount_for_forward',
        'test_export_weight_columns_use_string_format_for_consistency',
    ];
    if (str_contains($legacyFile, 'tests/Feature/Reports/') && in_array($identifier, $p11ExcelReportExports, true)) {
        return [
            'status' => 'DEFERRED_PHASE_11',
            'notes' => 'Excel (.xlsx) PhpSpreadsheet exports — Phase 11 reporting scope (Phases.md §11; no PhpSpreadsheet dependency).',
        ];
    }

    if (str_contains($legacyFile, 'truckbill_ownfleet/')) {
        if ((str_contains($legacyFile, 'InvoiceManagementTest.php') && $identifier === 'test_due_reminder_command_creates_app_notifications')
            || (str_contains($legacyFile, 'PhaseOneCloseTest.php') && $identifier === 'test_document_alert_notifier_creates_live_and_email_notifications')) {
            return [
                'status' => 'DEFERRED_PHASE_9',
                'notes' => 'Notifications, due reminders, and email/live document alerts — Phase 9 scope (Phases.md §9).',
            ];
        }

        // Phase 10 asset lifecycle & Phase 10 Vehicle Documents (metadata-only w/o upload, reminder_days_before, alert thresholds, EMI/services).
        // Operational Driver expiry filter (LEG-OWN-00766) & Phase 3 Vehicle upload/download/RBAC (00998, 01001, 01002) remain current scope.
        if (str_contains($legacyFile, 'VehicleMaintenanceTest.php')
            || str_contains($legacyFile, 'Unit/VehicleDocumentStatusTest.php')
            || (str_contains($legacyFile, 'VehicleDocumentStorageTest.php') && in_array($identifier, [
                'test_document_can_be_created_without_file_upload',
                'test_document_requires_issue_and_expiry_dates',
                'test_vehicle_cannot_have_duplicate_document_type',
            ], true))
            || (str_contains($legacyFile, 'ProductionReadinessTest.php') && $identifier === 'test_compliance_emi_endpoint_requires_permission')
            || (str_contains($legacyFile, 'SuperAdminDashboardTest.php') && $identifier === 'test_overdue_service_marks_truck_as_maintenance_and_raises_attention')
            || (str_contains($legacyFile, 'PhaseOneCloseTest.php') && in_array($identifier, [
                'test_expiring_documents_count_appears_for_roles_with_document_view',
                'test_expired_documents_count_appears_for_roles_with_document_view',
                'test_tyre_dashboard_stats_return_status_counts_for_admin',
                'test_dashboard_stats_return_tyre_period_totals_for_selected_period',
                'test_compliance_alerts_list_expired_and_expiring_documents',
                'test_compliance_alerts_include_due_services',
                'test_super_admin_can_update_document_alert_settings_per_user',
            ], true))) {
            return [
                'status' => 'DEFERRED_PHASE_10',
                'notes' => 'OwnFleet vehicle maintenance, document expiry alerts/reminder thresholds, EMI compliance, and tyre operations — Phase 10 Asset Management (Phases.md §10 / PRD §17).',
            ];
        }

        if (str_contains($legacyFile, 'TripExpenseImportTest.php')
            || str_contains($legacyFile, 'FleetMonthlyReportTest.php')
            || str_contains($legacyFile, 'VehicleUtilizationReportTest.php')
            || str_contains($legacyFile, 'FuelPerformanceReportTest.php')
            || str_contains($legacyFile, 'FuelAlertsTest.php')
            || str_contains($legacyFile, 'Unit/ReportDateRangeTest.php')
            || str_contains($legacyFile, 'Unit/ReportPaginatorTest.php')
            || (str_contains($legacyFile, 'TripManagementTest.php') && in_array($identifier, [
                'test_trip_profitability_report_returns_calculated_rows',
                'test_vehicle_wise_trip_report_includes_trip_count',
                'test_expense_summary_report_includes_trip_count',
                'test_route_profitability_report_uses_stored_leg_distances',
                'test_trip_report_export_returns_excel_for_selected_filters',
                'test_trip_report_export_excludes_trips_outside_date_range',
            ], true))) {
            return [
                'status' => 'DEFERRED_PHASE_11',
                'notes' => 'Reports, Excel exports, fuel analytics, and FASTag CSV import wizard — Phase 11 Reporting & Import Pack (Phases.md §11).',
            ];
        }
    }

    return null;
}

function classifyBlockedPolicy(string $legacyFile, string $identifier): ?array
{
    if (preg_match('#legacy/truckbill_partload/tests/Feature/(Agent|Party|Truck)?BulkUploadTest\.php$#', $legacyFile)
        || (str_contains($legacyFile, 'truckbill_ownfleet/tests/Feature/Api/BulkUploadTest.php') && ! str_contains($identifier, 'tyres_'))) {
        return [
            'status' => 'BLOCKED',
            'notes' => 'Unresolved PO policy gate PO-LGC-005 (PRODUCT_OWNER_DECISIONS_REQUIRED.md): Masters CSV/XLSX bulk import entity list & scope awaiting Product Owner decision.',
        ];
    }

    if (str_contains($legacyFile, 'VehicleManagementTest.php') && in_array($identifier, [
        'test_admin_can_create_vehicle_with_default_mileage_and_max_load',
        'test_admin_can_update_vehicle_fuel_tank_capacity',
        'test_user_can_view_vehicle_fuel_history_and_summary',
    ], true)) {
        return [
            'status' => 'BLOCKED',
            'notes' => 'Unresolved PO policy gap: Nexus Vehicle Master implements capacity_mt (max_load) and TripExpense.planned_efficiency, while vehicle-level default_mileage and fuel_tank_capacity_ltr are absent without explicit PO omission approval.',
        ];
    }

    if (str_contains($legacyFile, 'TripManagementTest.php') && in_array($identifier, [
        'test_trip_rejects_expected_mileage_and_freight_rate_above_max',
    ], true)) {
        return [
            'status' => 'BLOCKED',
            'notes' => 'Unresolved policy gap: Nexus does not enforce an arbitrary upper ceiling on TripExpense.planned_efficiency or freight_rate; requires explicit PO rule if ceiling is desired.',
        ];
    }

    if (str_contains($legacyFile, 'TyreLayoutManagementTest.php') && in_array($identifier, [
        'test_index_auto_seeds_standard_presets_when_tenant_has_no_layouts',
        'test_user_can_explicitly_seed_standard_presets_endpoint',
        'test_vehicle_creation_flow_auto_seeds_tyre_layouts_when_tenant_had_none',
    ], true)) {
        return [
            'status' => 'BLOCKED',
            'notes' => 'Missing current-scope parity feature: Nexus supports manual TyreLayoutService::create() but lacks automatic/endpoint seeding of standard Tyre Layout presets.',
        ];
    }

    return null;
}

function classifyNotApplicable(string $legacyFile, string $identifier): ?array
{
    if (str_contains($legacyFile, 'TallyAccountingTest.php') && $identifier === 'test_tally_xml_exporter_generates_valid_envelope_and_structure') {
        return [
            'status' => 'NOT_APPLICABLE',
            'notes' => 'Legacy desktop Tally XML export envelope omitted in Nexus (PRD.md §15 internal Tally-inspired accounting engine; double-entry posting scenarios in TallyAccountingTest remain mapped and executed).',
        ];
    }

    if (preg_match('/FreightBookingAmountVerifier.*console|LegacyCorrectionCommand/i', $legacyFile.' '.$identifier)) {
        return [
            'status' => 'NOT_APPLICABLE',
            'notes' => 'Legacy-only console guard without Nexus equivalent.',
        ];
    }

    if (str_contains($legacyFile, 'Accounting/Concerns/BuildsAccountingContext.php')) {
        return [
            'status' => 'NOT_APPLICABLE',
            'notes' => 'Partload accounting test helper trait (BuildsAccountingContext) with zero test assertions.',
        ];
    }

    if (str_contains($legacyFile, 'truckbill_ownfleet/')) {
        if (str_contains($legacyFile, 'tests/Feature/Feature/Api/')
            || str_contains($legacyFile, 'Unit/Modules/TripManagement/LoadClassifierTest.php')) {
            return [
                'status' => 'NOT_APPLICABLE',
                'notes' => 'Legacy empty scaffold test or removed Empty/Half/Full LoadClassifier without Nexus equivalent (Rules.md §9 multi-point allocations).',
            ];
        }
    }

    return null;
}

function classifySuperseded(string $legacyFile, string $identifier): ?array
{
    // --- NX-01: Unified Party Master & Rules.md §6 uniqueness rules ONLY ---
    if (str_contains($legacyFile, 'ConsigneeDisplayNameTest') || str_contains($legacyFile, 'ConsignorDisplayNameTest')) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'Unified Party Master display presentation (Rules.md §6).',
        ];
    }

    if (str_contains($legacyFile, 'LorryReceiptTest.php') && $identifier === 'test_store_rejects_same_consignor_and_consignee') {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'Unified Party Master intentionally allows one Party to hold both Consignor and Consignee roles (Rules.md §6).',
        ];
    }

    if ((str_contains($legacyFile, 'ConsigneeTest.php') && $identifier === 'test_store_enforces_uniqueness_per_company')
        || (str_contains($legacyFile, 'DriverTest.php') && $identifier === 'test_store_rejects_duplicate_mobile_in_company')
        || (str_contains($legacyFile, 'TransporterOwnerTest.php') && $identifier === 'test_transporter_store_rejects_duplicate_pan_within_company')
        || (str_contains($legacyFile, 'BrokerIdentityValidationTest.php') && $identifier === 'test_cannot_create_reference_with_duplicate_identity_in_same_tenant')
        || (str_contains($legacyFile, 'CustomerIdentityValidationTest.php') && $identifier === 'test_cannot_create_customer_with_duplicate_identity_in_same_tenant')
        || (str_contains($legacyFile, 'DriverManagementModuleTest.php') && $identifier === 'test_cannot_create_driver_with_duplicate_identity_in_same_tenant')
        || (str_contains($legacyFile, 'CompanyManagementTest.php') && in_array($identifier, [
            'test_cannot_create_company_with_duplicate_gst_or_pan',
            'test_company_can_keep_its_own_gst_and_pan_on_update',
            'test_cannot_update_company_to_use_another_companys_gst_or_pan',
            'test_cannot_create_company_with_invalid_or_duplicate_contact_number',
        ], true))
        || (str_contains($legacyFile, 'BranchManagementTest.php') && $identifier === 'test_branch_cannot_use_another_companys_contact_number')) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'Rules.md §6 explicitly abolishes mandatory uniqueness on PAN/GSTIN/mobile/email across Parties, Companies, and Branches.',
        ];
    }

    if (str_contains($legacyFile, 'GroupShowTest.php')) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'Legacy standalone /groups/{group} master superseded by unified PartyRoleType & Accounting AccountGroup register (Rules.md §6 / PRD §15).',
        ];
    }

    if ((str_contains($legacyFile, 'Unit/Modules/InvoiceManagement/GstCalculatorTest.php') && $identifier === 'test_broker_customer_skips_gst_even_for_regular_forward_charge')
        || (str_contains($legacyFile, 'InvoiceManagementTest.php') && in_array($identifier, [
            'test_broker_customer_invoice_skips_gst_for_regular_company',
            'test_customer_is_broker_flag_can_be_set_and_updated',
        ], true))) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-01',
            'notes' => 'Unified Party Master replaces legacy customer_is_broker_flag with PartyRoleType + Party.is_gst_applicable (Rules.md §6).',
        ];
    }

    // --- NX-02 / NX-03 / NX-04: Approved Nexus operational deviations ---
    if (str_contains($legacyFile, 'CorrectCombinedVoucherLinkedAmountsCommandTest.php')) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-02',
            'notes' => 'Obsolete repair artisan command replaced by atomic LinkedBiltyGroupService::payGroup().',
        ];
    }

    if (str_contains($legacyFile, 'CompanyEnterExitTest') && str_contains($identifier, 'without_confirm')) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-03',
            'notes' => 'Branch entry requires explicit confirmation in Nexus.',
        ];
    }

    if (str_contains($legacyFile, 'PromoPaymentTest.php')) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'NX-04',
            'notes' => 'Legacy promo/payment ledger dropped from Broker; handled in Nexus Control Plane SubscriptionPromoCode & billing.',
        ];
    }

    // --- RULES-15: Approved Phase 3 Subscription & Trial rules ---
    if (str_contains($legacyFile, 'AdminExtendTrialTest.php')
        || (str_contains($legacyFile, 'AdminOfflinePaymentCouponTest.php')
            && in_array($identifier, ['test_offline_payment_applies_valid_coupon', 'test_offline_payment_rejects_invalid_coupon'], true))) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'RULES-15',
            'notes' => 'Rules.md §15 fixed 15-day first-company trial and verified Razorpay payment rule replace legacy cross-app HMAC offline bypass/trial extensions.',
        ];
    }

    if (str_contains($legacyFile, 'CompanyShortNameCollisionTest.php')) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'PRD-07',
            'notes' => 'Approved Nexus Company schema (PRD.md §7) omits legacy Company.short_name; DocumentNumberSequence governs company/branch prefixes.',
        ];
    }

    // --- ADR-001 / ADR-006: Modular Monolith, Web-only Inertia + React ---
    if (str_contains($legacyFile, 'ListingQueryStringTest.php') && $identifier === 'test_params_ignores_datatables_search_array_and_uses_filter_search') {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'ADR-001',
            'notes' => 'jQuery DataTables search[value] array superseded by React/Inertia register filters.',
        ];
    }

    if (str_contains($legacyFile, 'DecisionDashboardTest.php') && $identifier === 'test_format_rupees_compact') {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'ADR-001',
            'notes' => 'Legacy Blade PHP currency helper superseded by React/TypeScript frontend formatting.',
        ];
    }

    // --- DEC-009 / AUD-REPO-006 / PRD-06: Auth, Settings & Internal RBAC ---
    if ((str_contains($legacyFile, 'Settings/SecurityTest.php') && $identifier === 'security page is displayed')
        || (str_contains($legacyFile, 'Auth/AuthenticationTest.php') && $identifier === 'users with two factor enabled are redirected to two factor challenge')) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'AUD-REPO-006',
            'notes' => 'Fortify twoFactorAuthentication intentionally omitted in Phases 1-2 baseline (config/fortify.php).',
        ];
    }

    if (str_contains($legacyFile, 'Settings/ProfileUpdateTest.php') && in_array($identifier, [
        'settings redirects to security for all users',
        'legacy profile settings routes redirect to security',
        'profile update route is no longer available',
    ], true)) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'DEC-009',
            'notes' => 'DEC-009 retains /settings -> /settings/profile for name-only self-service edits while keeping email immutable.',
        ];
    }

    if (str_contains($legacyFile, 'truckbill_admin/tests/Feature/ExampleTest.php') && $identifier === 'home redirects guests to login') {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'ADR-001',
            'notes' => 'HomeController serves public welcome gateway at / for guests while workspace/dashboard routes redirect guests to login.',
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
            'deviation_id' => 'PRD-06',
            'notes' => 'Legacy Sales Partner affiliate KYC & /partner-onboarding/{token} replaced by Nexus internal role boundary (PRD.md §6).',
        ];
    }

    if (str_contains($legacyFile, 'LoadingReportsBackupMigrationTest.php')) {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'RULES-14',
            'notes' => 'Rules.md §14 / PRD.md §14 implement on-the-fly ephemeral Loading Reports without loading_reports persistence tables.',
        ];
    }

    if (str_contains($legacyFile, 'UserManagementTest.php') && $identifier === 'soft-deleted user email can be reused') {
        return [
            'status' => 'SUPERSEDED_APPROVED',
            'deviation_id' => 'DEC-003',
            'notes' => 'DEC-003 / ADR-004 enforces global users.email uniqueness and prohibits User hard delete/restore; uses deactivate/reactivate.',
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
                'deviation_id' => 'ADR-001',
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
                'deviation_id' => 'ADR-006',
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
                'deviation_id' => 'PRD-06',
                'notes' => 'Legacy Sales Partner affiliate KYC & /partner-onboarding/{token} replaced by Nexus internal role boundary (PRD.md §6).',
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
                'deviation_id' => 'RULES-15',
                'notes' => 'Rules.md §15 fixed 15-day first-company trial & verified Razorpay payment rule replace offline payment bypass, trial extensions, and customer quota overrides.',
            ];
        }
    }

    // --- Partload approved architecture/schema differences ---
    if (str_contains($legacyFile, 'truckbill_partload/tests/Feature/')) {
        if (str_contains($legacyFile, 'MasterQuickStoreTest.php')
            && in_array($identifier, ['test_country_quick_store_creates_country', 'test_country_quick_store_requires_name'], true)) {
            return [
                'status' => 'SUPERSEDED_APPROVED',
                'deviation_id' => 'RULES-05',
                'notes' => 'IndiaGeographySeeder fixes Country to IN with 36 seeded Indian States/UTs; quick-create endpoints cover States and Cities only.',
            ];
        }

        if (str_contains($legacyFile, 'CompanyMasterBranchIdTest.php')
            && $identifier === 'test_company_master_tables_do_not_have_branch_id') {
            return [
                'status' => 'SUPERSEDED_APPROVED',
                'deviation_id' => 'RULES-05',
                'notes' => 'Rules.md §5 / §8 intentionally include nullable branch_id on parties, vehicles, and bank_cash_accounts to enforce company_shared vs branch_isolated data visibility.',
            ];
        }
    }

    // --- OwnFleet approved differences (ADR-001/006, DEC-003, PRD-11, RULES-09, RULES-10, RULES-18) ---
    if (str_contains($legacyFile, 'truckbill_ownfleet/')) {
        if (str_contains($legacyFile, 'AdminSubscriptionApiTest.php')
            || str_contains($legacyFile, 'VueAppTest.php')
            || str_contains($legacyFile, 'Unit/ApiResponseTest.php')
            || (str_contains($legacyFile, 'WebCompanyManagementTest.php') && $identifier === 'test_company_datatable_returns_json_for_ui_list')
            || (str_contains($legacyFile, 'LoginBranchValidationTest.php') && str_contains($identifier, 'api_token_endpoint'))
            || (str_contains($legacyFile, 'PermissionSystemTest.php') && $identifier === 'test_me_endpoint_includes_permissions')
            || (str_contains($legacyFile, 'AttendancePhaseOneTest.php') && in_array($identifier, [
                'test_month_overview_returns_grouped_lightweight_payload',
                'test_month_overview_is_available_on_app_api_prefix',
            ], true))
            || (str_contains($legacyFile, 'CompanyManagementTest.php') && in_array($identifier, [
                'test_tenant_id_and_company_id_alias_match_on_driver',
                'test_company_creation_provisions_trial_subscription_even_when_admin_api_is_unreachable',
            ], true))) {
            return [
                'status' => 'SUPERSEDED_APPROVED',
                'deviation_id' => 'ADR-006',
                'notes' => 'ADR-001 / ADR-006 web-only React+Inertia modular monolith replaces Vue SPA, DataTables JSON, Sanctum API tokens, /api/me, and remote admin_api HMAC fallback.',
            ];
        }

        if (str_contains($legacyFile, 'PayrollPayDaysSettingTest.php')
            || str_contains($legacyFile, 'Unit/MonthlyWageAccrualTest.php')
            || str_contains($legacyFile, 'Unit/MonthlySettlementCalculatorTest.php')
            || str_contains($legacyFile, 'MonthlyExpenseTest.php')
            || (str_contains($legacyFile, 'CompanyManagementTest.php') && $identifier === 'test_master_admin_can_set_company_payroll_pay_days_mode')
            || (str_contains($legacyFile, 'DriverAdvanceLedgerTest.php') && in_array($identifier, [
                'test_close_month_does_not_deduct_wallet_from_net_salary',
                'test_settlement_sheet_includes_advance_fields',
                'test_settlement_patch_can_set_advance_deducted',
                'test_settlement_patch_bonus_increases_net_salary',
                'test_settlement_patch_diesel_deduction_reduces_net_salary',
            ], true))
            || (str_contains($legacyFile, 'DriverManagementModuleTest.php') && in_array($identifier, [
                'test_attendance_marking_sets_wage_owner_driver_and_wage_amount',
                'test_admin_can_delete_driver_assignment_without_paid_attendance',
                'test_admin_can_delete_driver_assignment_when_wage_is_paid_in_attendance',
                'test_admin_can_update_driver_assignment_without_paid_attendance',
            ], true))
            || (str_contains($legacyFile, 'AttendancePhaseOneTest.php') && in_array($identifier, [
                'test_attendance_auto_sets_wage_for_present_driver',
                'test_absent_with_alternate_driver_credits_primary_and_records_substitute_payment',
                'test_cannot_mark_wage_paid_when_no_wage_is_due',
                'test_moderator_can_manage_attendance_but_not_close_month',
                'test_moderator_cannot_view_monthly_settlement',
                'test_accountant_can_view_and_export_settlement_but_not_manage_wages',
                'test_close_month_creates_monthly_wage_summary_from_attendance',
                'test_close_month_credits_primary_for_substitute_days_and_records_substitute_reference',
                'test_mark_monthly_wage_paid_updates_monthly_and_daily_status',
            ], true))
            || (str_contains($legacyFile, 'AttendanceExceptionFlowTest.php') && in_array($identifier, [
                'test_absent_exception_reduces_auto_present_and_close_month_uses_present_days_pay',
                'test_close_month_rejects_current_and_future_months',
                'test_exceptions_are_blocked_after_month_is_closed',
                'test_settlement_sheet_vehicle_matrix_shows_day_marks',
                'test_substitute_only_line_has_zero_payroll_gross',
                'test_all_substitute_marked_days_count_even_when_wage_owner_missing',
                'test_mark_all_paid_reopen_and_unlock_month',
                'test_closed_month_freezes_settlement_snapshot_and_assignment_history',
                'test_settlement_sheet_can_be_exported_as_excel',
            ], true))
            || (str_contains($legacyFile, 'PhaseOneCloseTest.php') && in_array($identifier, [
                'test_moderator_can_access_attendance_reports',
                'test_admin_can_export_attendance_report_csv',
            ], true))) {
            return [
                'status' => 'SUPERSEDED_APPROVED',
                'deviation_id' => 'PRD-11',
                'notes' => 'PRD.md §11 & VehicleDriverAttendanceService exclude driver HR/monthly wage payroll accrual and settlement runs from Nexus OwnFleet (subject to PO-LGC-008 permanent exclusion confirmation).',
            ];
        }

        if (str_contains($legacyFile, 'ChallanManagementTest.php')
            || (str_contains($legacyFile, 'ProductionReadinessTest.php') && $identifier === 'test_duplicate_challan_number_is_rejected_per_tenant')) {
            return [
                'status' => 'SUPERSEDED_APPROVED',
                'deviation_id' => 'PRD-11',
                'notes' => 'Legacy OwnFleet RTO traffic-violation challans excluded; Challans in Nexus belong exclusively to Phase 7 Partload dispatch (PRD.md §14).',
            ];
        }

        if (str_contains($legacyFile, 'VehicleDocumentStorageTest.php') && $identifier === 'test_deleting_document_removes_file_from_disk') {
            return [
                'status' => 'SUPERSEDED_APPROVED',
                'deviation_id' => 'DEC-003',
                'notes' => 'DEC-003 & Rules.md §18 prohibit physical erasure of historical files; soft-deleted attachments remain retained and count toward storage.',
            ];
        }

        if ((str_contains($legacyFile, 'CompanyManagementTest.php') && $identifier === 'test_company_document_color_can_be_set_and_updated')
            || (str_contains($legacyFile, 'BranchManagementTest.php') && in_array($identifier, [
                'test_branch_deletion_impact_returns_truck_and_driver_counts',
                'test_deleting_branch_clears_assigned_user_branch_id',
                'test_unique_branch_number_cannot_be_reused',
                'test_branch_number_settings_can_be_set_on_create',
                'test_branch_number_settings_can_change_after_trips_exist',
                'test_branch_can_use_company_logo_or_own_logo',
                'test_branch_update_keeps_existing_logo_when_no_file_is_provided',
            ], true))
            || (str_contains($legacyFile, 'VehicleManagementTest.php') && in_array($identifier, [
                'test_vehicle_creation_is_blocked_when_subscription_vehicle_limit_reached',
                'test_deleting_a_vehicle_frees_a_subscription_truck_slot',
                'test_admin_creating_deleted_vehicle_creates_new_entry_and_leaves_archived',
                'test_user_can_view_archived_vehicles_for_current_branch',
                'test_user_can_restore_archived_vehicle',
                'test_archived_vehicle_resource_has_can_restore_flag',
            ], true))) {
            return [
                'status' => 'SUPERSEDED_APPROVED',
                'deviation_id' => 'DEC-003',
                'notes' => 'DEC-003 (no restore / branch deactivation / immutable vehicle soft-delete) & PRD.md §7 Company/Branch schema replace legacy branch_number, document_color, and truck-slot limits (Nexus prices per branch/seat/module).',
            ];
        }

        if (str_contains($legacyFile, 'DriverManagementModuleTest.php') && in_array($identifier, [
            'test_driver_assignment_update_cannot_move_before_driver_joining_date',
            'test_admin_cannot_delete_current_driver_assignment',
            'test_admin_cannot_delete_driver_assignment_with_linked_trips',
        ], true)) {
            return [
                'status' => 'SUPERSEDED_APPROVED',
                'deviation_id' => 'DEC-003',
                'notes' => 'DEC-003 immutable assignment history: VehicleDriverAssignmentService replaces mutable PUT/DELETE driver-assignment endpoints with append/close assignPrimaryDriver & removePrimaryDriver (joining-date check enforced on assignPrimaryDriver, LEG-OWN-00767).',
            ];
        }

        if (str_contains($legacyFile, 'InvoiceManagementTest.php') && in_array($identifier, [
            'test_combined_invoice_pdf_lists_all_route_consignors_and_consignees',
            'test_combined_invoice_pdf_deduplicates_identical_consignors_and_consignees',
            'test_invoice_preview_and_generate_honor_per_group_sequence_overrides',
            'test_invoice_generation_rejects_duplicate_group_sequences',
        ], true)) {
            return [
                'status' => 'SUPERSEDED_APPROVED',
                'deviation_id' => 'RULES-10',
                'notes' => 'Rules.md §9 & §10 (1 OwnFleet LR = 1 Trip = 1 Billing Customer; TripInvoiceService single or multi-LR invoice per Billing Customer with DocumentNumberSequence) replace legacy multi-customer-per-trip group_sequences overrides and route-leg PDF deduplication.',
            ];
        }

        if (str_contains($legacyFile, 'TripManagementTest.php') && in_array($identifier, [
            'test_next_trip_number_preview_returns_sequential_format',
            'test_trip_numbers_are_scoped_per_branch_within_same_company',
            'test_stop_expense_route_leg_sequence_is_persisted_and_returned',
            'test_trip_update_can_clear_route_leg_customer_without_changing_route_structure',
            'test_trip_update_persists_route_leg_distance_km_without_changing_route_structure',
            'test_trip_create_and_update_allow_optional_route_leg_distance_km',
            'test_trip_create_requires_customer_on_loaded_route_leg',
            'test_trip_create_allows_empty_return_leg_without_customer',
            'test_trip_update_rejects_clearing_customer_on_loaded_route_leg',
            'test_trip_update_with_unchanged_route_legs_preserves_expense_trip_route_leg_id',
            'test_single_leg_trip_auto_assigns_loading_and_unloading_to_stop',
            'test_trip_number_accepts_sequence_override',
            'test_trip_number_uses_document_date_and_rejects_duplicate_sequence',
            'test_trip_number_blank_year_omits_second_separator',
            'test_trip_number_financial_year_uses_april_march_boundary',
            'test_archived_trip_numbers_are_not_reused',
            'test_status_change_preserves_trip_expenses_and_route_leg_links',
            'test_cannot_update_route_when_leg_has_expenses',
            'test_trip_list_can_filter_by_trip_type',
            'test_trip_persists_snapshot_fields_and_runtime_load_classification',
            'test_update_trip_allows_meter_reading_changes_on_edit',
            'test_update_trip_succeeds_when_driver_assignment_changed_but_start_date_unchanged',
            'test_update_trip_allows_start_date_change_without_driver_revalidation',
            'test_check_trip_window_reports_vehicle_overlap_for_open_trip',
            'test_check_trip_window_allows_dates_after_open_trip_ends',
            'test_check_trip_window_blocks_future_dates_when_open_trip_has_no_end_date',
            'test_check_trip_window_ignores_cancelled_trip',
            'test_one_way_trip_skips_return_to_start_validation',
            'test_round_trip_still_requires_return_to_start',
            'test_archived_trip_can_still_be_viewed',
            'test_archived_trip_archive_impact_returns_not_found',
            'test_admin_can_restore_archived_trip',
            'test_admin_cannot_restore_active_trip',
            'test_moderator_cannot_restore_archived_trip',
            'test_trip_persists_goods_name_on_route_legs',
            'test_legacy_diesel_expense_outside_meter_range_can_be_saved_when_unchanged',
            'test_trip_archive_impact_returns_summary_and_expense_breakdown',
            'test_admin_can_archive_in_progress_trip_with_reason',
            'test_admin_can_archive_cancelled_trip_with_reason',
            'test_created_trip_cannot_transition_directly_to_cancelled',
            'test_cancel_in_progress_trip_requires_end_meter_and_syncs_vehicle_odometer',
        ], true)) {
            return [
                'status' => 'SUPERSEDED_APPROVED',
                'deviation_id' => 'RULES-09',
                'notes' => 'Rules.md §9 & PRD.md §11 (1 OwnFleet LR = 1 Trip, TripPickup/TripDrop/TripDropPickupAllocation, Pending-only soft-delete with no restore, Pending/InProgress cancel without cancellation odometer, immutable expenses, no standalone trip_number or trip_type/return-to-start restrictions).',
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

    $row = classifyDeferral($legacyFile, $identifier)
        ?? classifyBlockedPolicy($legacyFile, $identifier)
        ?? classifyNotApplicable($legacyFile, $identifier)
        ?? classifySuperseded($legacyFile, $identifier);

    if ($row === null && isset($preserved[$id])) {
        $outcomes[] = $preserved[$id];
        $counts[(string) $preserved[$id]['status']] = ($counts[(string) $preserved[$id]['status']] ?? 0) + 1;

        continue;
    }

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
    'description' => 'Full legacy scenario classification. Rebuild via php scripts/build-legacy-scenario-outcomes.php; audit PASS rows via promote-legacy-scenario-pass.php.',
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
