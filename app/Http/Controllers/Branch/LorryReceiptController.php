<?php

namespace App\Http\Controllers\Branch;

use App\Domains\Broker\LinkedBilty\LinkedBiltyGroupService;
use App\Domains\Broker\LorryHire\LorryHireService;
use App\Domains\Company\CompanyAccessService;
use App\Domains\Consignment\BiltyPrintConfig;
use App\Domains\Consignment\Dependency\CompositeLrDependencyGuard;
use App\Domains\Consignment\Enums\FreightRateType;
use App\Domains\Consignment\Enums\LrStatus;
use App\Domains\Consignment\Enums\LrWorkflowContext;
use App\Domains\Consignment\Exceptions\LorryReceiptAuthorizationException;
use App\Domains\Consignment\Exceptions\LorryReceiptConflictException;
use App\Domains\Consignment\Exceptions\LorryReceiptDomainException;
use App\Domains\Consignment\LorryReceiptOperationalStatusService;
use App\Domains\Consignment\LorryReceiptService;
use App\Domains\Consignment\LrVehicleClassificationService;
use App\Domains\Consignment\LrWorkflowContextResolver;
use App\Domains\Document\DocumentAttachmentService;
use App\Domains\Master\Party\Enums\PartyRoleType;
use App\Domains\Master\Party\PartyOptionQuery;
use App\Domains\Master\Vehicle\Enums\VehicleOwnership;
use App\Domains\OwnFleet\Enums\TripStatus;
use App\Domains\OwnFleet\Invoice\Enums\TripInvoiceStatus;
use App\Domains\OwnFleet\Trip\Exceptions\TripAuthorizationException;
use App\Domains\OwnFleet\Trip\OwnFleetBiltyTripOrchestrator;
use App\Domains\OwnFleet\Trip\TripService;
use App\Domains\Partload\Enums\PartloadFreightPaymentTerm;
use App\Domains\Rbac\PermissionAuthorizer;
use App\Domains\Rbac\PermissionCodes;
use App\Domains\Subscription\Entitlement\CompanyCapabilities;
use App\Domains\Subscription\Entitlement\CompanyCapabilityResolver;
use App\Domains\Subscription\Entitlement\CoreModuleEntitlementResolver;
use App\Domains\Tax\EffectiveGstConfigurationResolver;
use App\Http\Controllers\Branch\Concerns\AuthorizesBranchPanel;
use App\Http\Controllers\Branch\Concerns\PresentsBiltyForm;
use App\Http\Controllers\Branch\Concerns\PresentsDocumentDrawer;
use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Company;
use App\Models\DriverAdvanceEntry;
use App\Models\LorryReceipt;
use App\Models\LrAdditionalCharge;
use App\Models\LrEwayBill;
use App\Models\LrGoodsRow;
use App\Models\Trip;
use App\Models\TripInvoice;
use App\Models\User;
use App\Support\Presentation\FreightAmountPresentation;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Branch Unified LR Inertia UI (Phase 4 Batch E).
 */
class LorryReceiptController extends Controller
{
    use AuthorizesBranchPanel;
    use PresentsBiltyForm;
    use PresentsDocumentDrawer;

    public function __construct(
        private readonly CompanyAccessService $access,
        private readonly PermissionAuthorizer $authorizer,
        private readonly LorryReceiptService $lorryReceipts,
        private readonly LrWorkflowContextResolver $contextResolver,
        private readonly LrVehicleClassificationService $vehicleClassification,
        private readonly TripService $trips,
        private readonly OwnFleetBiltyTripOrchestrator $ownFleetBiltyTrip,
        private readonly LorryReceiptOperationalStatusService $lrOperationalStatus,
        private readonly LorryHireService $lorryHires,
        private readonly FreightAmountPresentation $freightPresentation,
        private readonly DocumentAttachmentService $documents,
        private readonly CoreModuleEntitlementResolver $moduleEntitlements = new CoreModuleEntitlementResolver,
        private readonly LinkedBiltyGroupService $linkedBilties = new LinkedBiltyGroupService,
    ) {}

    public function index(Request $request, Company $company, Branch $branch): Response
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::LR_VIEW);

        $ownership = $request->string('ownership')->toString() ?: null;
        $workflowContext = $request->string('workflow_context')->toString() ?: null;
        $fromDate = $request->string('from_date')->toString() ?: null;
        $toDate = $request->string('to_date')->toString() ?: null;
        $consignorPartyId = $request->string('consignor_party_id')->toString() ?: null;
        $consigneePartyId = $request->string('consignee_party_id')->toString() ?: null;

        if ($workflowContext === LrWorkflowContext::Partload->value
            && ! $request->hasAny(['from_date', 'to_date', 'q', 'search', 'status', 'ownership', 'consignor_party_id', 'consignee_party_id', 'all_dates'])) {
            $fromDate = now()->startOfMonth()->toDateString();
            $toDate = now()->endOfMonth()->toDateString();
        }

        $page = $this->lorryReceipts->search(
            company: $company,
            branch: $branch,
            query: $request->string('q')->toString() ?: null,
            status: $request->string('status')->toString() ?: null,
            workflowContext: $workflowContext,
            ownership: $ownership,
            perPage: min(100, max(1, (int) $request->input('per_page', 15))),
            fromDate: $fromDate,
            toDate: $toDate,
            consignorPartyId: $consignorPartyId,
            consigneePartyId: $consigneePartyId,
        );

        $maySeeFreight = $this->freightPresentation->viewerMaySeeFreight($actor, $company, $branch);
        $permissions = $this->lrPermissions($actor, $company, $branch, $maySeeFreight);
        $partyOptions = app(PartyOptionQuery::class);

        return Inertia::render('branch/lorry-receipts/index', [
            'filters' => [
                'q' => $request->string('q')->toString(),
                'status' => $request->string('status')->toString(),
                'workflow_context' => $request->string('workflow_context')->toString(),
                'ownership' => $ownership ?? '',
                'from_date' => $fromDate ?? '',
                'to_date' => $toDate ?? '',
                'consignor_party_id' => $consignorPartyId ?? '',
                'consignee_party_id' => $consigneePartyId ?? '',
            ],
            'defaultDateRange' => [
                'from_date' => now()->startOfMonth()->toDateString(),
                'to_date' => now()->toDateString(),
            ],
            'filterOptions' => [
                'consignors' => $partyOptions->forRoles($company, $branch, PartyRoleType::Consignor, 300),
                'consignees' => $partyOptions->forRoles($company, $branch, PartyRoleType::Consignee, 300),
            ],
            'permissions' => $permissions,
            'statusOptions' => collect(LrStatus::cases())
                ->reject(fn (LrStatus $status): bool => $status === LrStatus::Cancelled)
                ->map(fn (LrStatus $status): array => [
                    'value' => $status->value,
                    'label' => $status->label(),
                ])->values()->all(),
            'contextOptions' => $this->contextOptions($company),
            'createAction' => $permissions['can_create']
                ? $this->createActionPayload($company, $actor, $branch)
                : null,
            'linkedCreateUrl' => $permissions['can_create'] && $this->canCreateLinkedBilty($actor, $company, $branch)
                ? route('branch.broker.linked-bilties.create', absolute: false)
                : null,
            'lorryReceipts' => [
                'data' => collect($page->items())->map(
                    fn (LorryReceipt $lr): array => $this->listPayload($lr, $maySeeFreight, $actor, $company, $branch),
                )->values()->all(),
                'meta' => [
                    'current_page' => $page->currentPage(),
                    'last_page' => $page->lastPage(),
                    'total' => $page->total(),
                    'per_page' => $page->perPage(),
                ],
            ],
            'urls' => [
                'index' => route('branch.lorry-receipts.index', absolute: false),
                'create' => route('branch.lorry-receipts.create', absolute: false),
            ],
        ]);
    }

    public function create(Request $request, Company $company, Branch $branch): Response|RedirectResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::LR_CREATE);

        $origin = $this->requestOrigin($request);
        $resolution = $this->contextResolver->resolveForCreate($company, $actor, $branch, $origin);

        if ($resolution['status'] === 'blocked') {
            return Inertia::render('branch/lorry-receipts/blocked', [
                'reason' => $resolution['reason'],
                'urls' => [
                    'index' => route('branch.lorry-receipts.index', absolute: false),
                ],
            ]);
        }

        $formMode = $resolution['form_mode'];
        $context = $resolution['context'];

        return Inertia::render('branch/lorry-receipts/create', [
            'mode' => 'create',
            'formMode' => $formMode,
            'workflowContext' => $context?->value,
            'contextLabel' => $formMode === LrWorkflowContextResolver::FORM_PARTLOAD
                ? 'Partload'
                : 'Lorry Receipt',
            'lorryReceipt' => null,
            'formOptions' => $this->formOptions($company, $branch, $actor, $formMode),
            'permissions' => $this->lrPermissions(
                $actor,
                $company,
                $branch,
                $this->freightPresentation->viewerMaySeeFreight($actor, $company, $branch),
            ),
            'urls' => [
                'index' => route('branch.lorry-receipts.index', absolute: false),
                'store' => route('branch.lorry-receipts.store', absolute: false),
                ...$this->biltyMasterUrls($actor, $company, $branch, $this->access, $this->authorizer),
            ],
        ]);
    }

    public function store(Request $request, Company $company, Branch $branch): RedirectResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::LR_CREATE);

        $formMode = strtolower(trim((string) $request->input('form_mode', '')));
        $origin = $this->requestOrigin($request);
        if ($formMode === LrWorkflowContextResolver::FORM_PARTLOAD) {
            $origin = LrWorkflowContext::Partload->value;
        } elseif ($formMode === LrWorkflowContextResolver::FORM_TRUCK) {
            $origin = null;
        }

        $resolution = $this->contextResolver->resolveForCreate($company, $actor, $branch, $origin);

        if ($resolution['status'] !== 'ready') {
            throw ValidationException::withMessages([
                'form_mode' => $resolution['reason'],
            ]);
        }

        $payload = $this->validatedPayload($request);

        if ($resolution['form_mode'] === LrWorkflowContextResolver::FORM_PARTLOAD) {
            if (! empty($payload['vehicle_id'])) {
                throw ValidationException::withMessages([
                    'vehicle_id' => 'Vehicle is not used for Partload LRs.',
                ]);
            }

            if (
                array_key_exists('workflow_context', $payload)
                && (string) $payload['workflow_context'] !== LrWorkflowContext::Partload->value
            ) {
                throw ValidationException::withMessages([
                    'workflow_context' => 'Forged workflow context was rejected.',
                ]);
            }

            $payload['workflow_context'] = LrWorkflowContext::Partload->value;
            $payload['vehicle_id'] = null;
        } else {
            $vehicleId = (string) ($payload['vehicle_id'] ?? '');
            if ($vehicleId === '') {
                throw ValidationException::withMessages([
                    'vehicle_id' => 'Vehicle is required.',
                ]);
            }

            $classified = $this->vehicleClassification->resolveFromVehicleId($company, $branch, $vehicleId);
            $resolvedContext = $classified['context'];

            if (
                array_key_exists('workflow_context', $payload)
                && filled($payload['workflow_context'])
                && (string) $payload['workflow_context'] !== $resolvedContext->value
            ) {
                throw ValidationException::withMessages([
                    'workflow_context' => 'Forged workflow context was rejected. Classification follows vehicle ownership.',
                ]);
            }

            $payload['workflow_context'] = $resolvedContext->value;
            $payload['vehicle_id'] = $classified['vehicle']->id;
        }

        $isOwnFleet = $payload['workflow_context'] === LrWorkflowContext::OwnFleet->value;

        try {
            if ($isOwnFleet) {
                $created = $this->ownFleetBiltyTrip->create($company, $branch, $actor, $payload, true);
                $lr = $created['lorry_receipt'];
                $trip = $created['trip'];
            } else {
                $lr = $this->lorryReceipts->create($company, $branch, $actor, $payload);
                $trip = null;
            }
        } catch (ValidationException $e) {
            throw $e;
        } catch (LorryReceiptAuthorizationException|TripAuthorizationException $e) {
            abort(403, $e->getMessage());
        } catch (LorryReceiptConflictException $e) {
            throw ValidationException::withMessages(['lr_number' => $e->getMessage()]);
        } catch (LorryReceiptDomainException $e) {
            throw ValidationException::withMessages(['workflow_context' => $e->getMessage()]);
        }

        $redirectToHire = $request->boolean('redirect_to_hire')
            && $lr->workflow_context === LrWorkflowContext::Broker
            && $this->customerAllows(
                $actor,
                $company,
                $branch,
                PermissionCodes::BROKER_LORRY_HIRE_CREATE,
            );

        if ($redirectToHire) {
            return redirect()
                ->route('branch.broker.lorry-hires.create-from-lr', [$lr])
                ->with('success', 'Bilty created. Continue with Lorry Hire.');
        }

        $openExpenses = $request->boolean('redirect_to_trip')
            && $trip !== null
            && $this->customerAllows(
                $actor,
                $company,
                $branch,
                PermissionCodes::TRIP_VIEW,
            );

        if ($openExpenses) {
            return redirect()
                ->route('branch.trips.expenses', [$trip])
                ->with('success', 'Bilty and Trip created. Continue with expenses and status.');
        }

        if ($trip !== null) {
            return redirect()
                ->route('branch.lorry-receipts.show', [$lr])
                ->with('success', 'Bilty created with OwnFleet Trip context.');
        }

        return redirect()
            ->route('branch.lorry-receipts.show', [$lr])
            ->with('success', 'Lorry Receipt created.');
    }

    public function changeStatus(
        Request $request,
        LorryReceipt $lorryReceipt,
        Company $company,
        Branch $branch,
    ): RedirectResponse {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::LR_EDIT);
        $this->assertLr($lorryReceipt, $company, $branch);

        $validated = $request->validate([
            'status' => ['required', 'string', Rule::in([
                LrStatus::InProgress->value,
                LrStatus::Delivered->value,
            ])],
            'starting_odometer' => ['nullable', 'numeric', 'min:0'],
            'ending_odometer' => ['nullable', 'numeric', 'min:0'],
            'departure_at' => ['nullable', 'date'],
            'actual_arrival_at' => ['nullable', 'date'],
            'remark' => ['nullable', 'string', 'max:500'],
            'return_to' => ['nullable', 'string', Rule::in(['index', 'expenses'])],
        ]);

        try {
            $this->lrOperationalStatus->changeStatus($lorryReceipt, $actor, $validated);
        } catch (ValidationException $e) {
            throw $e;
        } catch (LorryReceiptDomainException $e) {
            abort(403, $e->getMessage());
        }

        $statusLabel = LrStatus::from($validated['status'])->label();

        if (($validated['return_to'] ?? null) === 'expenses') {
            $trip = $this->trips->tripForLorryReceipt($lorryReceipt);
            if ($trip !== null) {
                return redirect()
                    ->route('branch.trips.expenses', [$trip])
                    ->with('success', 'Bilty status updated to '.$statusLabel.'.');
            }
        }

        return redirect()
            ->route('branch.lorry-receipts.index')
            ->with('success', 'Bilty status updated to '.$statusLabel.'.');
    }

    public function show(Request $request, LorryReceipt $lorryReceipt, Company $company, Branch $branch): Response
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::LR_VIEW);
        $this->assertLr($lorryReceipt, $company, $branch);

        $lorryReceipt->load([
            'goodsRows.goodsType',
            'ewayBills',
            'additionalCharges',
            'consignor',
            'consignee',
            'billingCustomer',
            'fromStation',
            'toStation',
            'vehicle',
            'driver',
            'intendedPayee',
            'referenceByParty',
            'tripInvoiceLines.invoice',
        ]);

        $linkedTrip = $this->trips->tripForLorryReceipt($lorryReceipt);
        $linkedTrip?->loadMissing(['driver', 'primaryDriver', 'substituteDriver', 'pickups.station', 'drops.station']);
        $lorryReceipt->setRelation('trip', $linkedTrip);
        $linkedLorryHire = $this->lorryHires->hireForLorryReceipt($lorryReceipt);
        $lorryReceipt->setRelation('lorryHire', $linkedLorryHire);

        $maySeeFreight = $this->freightPresentation->viewerMaySeeFreight($actor, $company, $branch);
        $primaryOperation = $this->primaryOperationAction($lorryReceipt, $actor, $company, $branch);

        return Inertia::render('branch/lorry-receipts/show', [
            'lorryReceipt' => $this->detailPayload($lorryReceipt, $maySeeFreight),
            'permissions' => $this->lrPermissions($actor, $company, $branch, $maySeeFreight),
            'primaryOperation' => $primaryOperation,
            'linkedTrip' => $linkedTrip === null ? null : $this->tripSummaryPayload($linkedTrip, $maySeeFreight),
            'linkedLorryHire' => $linkedLorryHire === null ? null : [
                'id' => $linkedLorryHire->id,
                'hire_number' => $linkedLorryHire->hire_number,
                'show_url' => route('branch.broker.lorry-hires.show', [$linkedLorryHire], absolute: false),
                'edit_url' => $this->customerAllows($actor, $company, $branch, PermissionCodes::BROKER_LORRY_HIRE_EDIT)
                    ? route('branch.broker.lorry-hires.edit', [$linkedLorryHire], absolute: false)
                    : null,
            ],
            'urls' => [
                'index' => route('branch.lorry-receipts.index', absolute: false),
                'edit' => route('branch.lorry-receipts.edit', [$lorryReceipt], absolute: false),
                'cancel' => route('branch.lorry-receipts.cancel', [$lorryReceipt], absolute: false),
                'destroy' => route('branch.lorry-receipts.destroy', [$lorryReceipt], absolute: false),
                'print' => route('branch.lorry-receipts.print', [$lorryReceipt], absolute: false),
                'documents' => route('branch.documents.index', [
                    'parentType' => 'lorry_receipt',
                    'parentId' => $lorryReceipt->id,
                ], absolute: false),
            ],
            'documentDrawer' => $this->documentDrawerPayload(
                $actor,
                $company,
                $branch,
                'lorry_receipt',
                $lorryReceipt->id,
                $this->documents,
                [
                    'can_create' => $this->customerAllows($actor, $company, $branch, PermissionCodes::LR_EDIT),
                    'can_edit' => $this->customerAllows($actor, $company, $branch, PermissionCodes::LR_EDIT),
                    'can_delete' => $this->customerAllows($actor, $company, $branch, PermissionCodes::LR_DELETE),
                ],
            ),
        ]);
    }

    public function edit(Request $request, LorryReceipt $lorryReceipt, Company $company, Branch $branch): Response|RedirectResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::LR_EDIT);
        $this->assertLr($lorryReceipt, $company, $branch);
        $this->assertWorkflowContextMutable($company, $lorryReceipt->workflow_context);

        if ($lorryReceipt->status !== LrStatus::Pending) {
            abort(422, 'Only pending Lorry Receipts can be edited.');
        }

        $linkedGroup = $lorryReceipt->linkedBiltyMembership?->group;
        if ($linkedGroup !== null && $this->linkedBilties->editBlockReason($linkedGroup) === null) {
            return redirect()->route('branch.broker.linked-bilties.edit', [$linkedGroup]);
        }

        $lorryReceipt->load([
            'goodsRows.goodsType',
            'ewayBills',
            'additionalCharges',
            'driver',
            'intendedPayee',
            'referenceByParty',
        ]);
        $linkedTrip = $this->trips->tripForLorryReceipt($lorryReceipt);
        $linkedTrip?->loadMissing(['driver', 'primaryDriver', 'substituteDriver', 'pickups.station', 'drops.station']);
        $lorryReceipt->setRelation('trip', $linkedTrip);
        $context = $lorryReceipt->workflow_context;

        $formMode = $context === LrWorkflowContext::Partload
            ? LrWorkflowContextResolver::FORM_PARTLOAD
            : LrWorkflowContextResolver::FORM_TRUCK;

        $maySeeFreight = $this->freightPresentation->viewerMaySeeFreight($actor, $company, $branch);

        return Inertia::render('branch/lorry-receipts/edit', [
            'mode' => 'edit',
            'formMode' => $formMode,
            'workflowContext' => $context->value,
            'contextLabel' => $this->contextResolver->labelFor($context),
            'lorryReceipt' => $this->detailPayload($lorryReceipt, $maySeeFreight),
            'formOptions' => $this->formOptions($company, $branch, $actor, $formMode),
            'permissions' => $this->lrPermissions($actor, $company, $branch, $maySeeFreight),
            'urls' => [
                'index' => route('branch.lorry-receipts.index', absolute: false),
                'show' => route('branch.lorry-receipts.show', [$lorryReceipt], absolute: false),
                'update' => route('branch.lorry-receipts.update', [$lorryReceipt], absolute: false),
                ...$this->biltyMasterUrls($actor, $company, $branch, $this->access, $this->authorizer),
            ],
        ]);
    }

    public function update(Request $request, LorryReceipt $lorryReceipt, Company $company, Branch $branch): RedirectResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::LR_EDIT);
        $this->assertLr($lorryReceipt, $company, $branch);
        $this->assertWorkflowContextMutable($company, $lorryReceipt->workflow_context);

        $payload = $this->validatedPayload($request, forUpdate: true);
        $payload['workflow_context'] = $lorryReceipt->workflow_context->value;
        $this->linkedBilties->assertMemberSharedFieldsUnchanged($lorryReceipt, $payload);

        try {
            if ($lorryReceipt->workflow_context === LrWorkflowContext::OwnFleet) {
                $updated = $this->ownFleetBiltyTrip->update($lorryReceipt, $actor, $payload)['lorry_receipt'];
            } else {
                $updated = $this->lorryReceipts->update($lorryReceipt, $actor, $payload);
            }
        } catch (ValidationException $e) {
            throw $e;
        } catch (LorryReceiptAuthorizationException|TripAuthorizationException $e) {
            abort(403, $e->getMessage());
        } catch (LorryReceiptDomainException $e) {
            throw ValidationException::withMessages(['status' => $e->getMessage()]);
        }

        return redirect()
            ->route('branch.lorry-receipts.show', [$updated])
            ->with('success', 'Lorry Receipt updated.');
    }

    public function destroy(Request $request, LorryReceipt $lorryReceipt, Company $company, Branch $branch): RedirectResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::LR_DELETE);
        $this->assertLr($lorryReceipt, $company, $branch);

        $validated = $request->validate([
            'remark' => ['required', 'string', 'min:3', 'max:500'],
        ]);

        try {
            $this->lorryReceipts->softDelete($lorryReceipt, $actor, $validated['remark']);
        } catch (LorryReceiptAuthorizationException $e) {
            abort(403, $e->getMessage());
        } catch (LorryReceiptConflictException|LorryReceiptDomainException $e) {
            throw ValidationException::withMessages(['delete' => $e->getMessage()]);
        }

        return redirect()
            ->route('branch.lorry-receipts.index')
            ->with('success', 'Lorry Receipt deleted.');
    }

    public function cancel(Request $request, LorryReceipt $lorryReceipt, Company $company, Branch $branch): RedirectResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::LR_CANCEL);
        $this->assertLr($lorryReceipt, $company, $branch);

        $validated = $request->validate([
            'remark' => ['required', 'string', 'max:2000'],
        ]);

        try {
            $this->lorryReceipts->cancel($lorryReceipt, $actor, $validated['remark']);
        } catch (ValidationException $e) {
            throw $e;
        } catch (LorryReceiptAuthorizationException $e) {
            abort(403, $e->getMessage());
        } catch (LorryReceiptConflictException|LorryReceiptDomainException $e) {
            throw ValidationException::withMessages(['remark' => $e->getMessage()]);
        }

        return redirect()
            ->route('branch.lorry-receipts.show', [$lorryReceipt])
            ->with('success', 'Lorry Receipt cancelled.');
    }

    public function print(Request $request, LorryReceipt $lorryReceipt, Company $company, Branch $branch): Response
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::LR_VIEW);
        $this->assertLr($lorryReceipt, $company, $branch);

        $lorryReceipt->load([
            'goodsRows.goodsType',
            'goodsRows.packageType',
            'ewayBills',
            'additionalCharges',
            'consignor',
            'consignee',
            'billingCustomer',
            'fromStation',
            'toStation',
            'vehicle',
            'driver',
            'intendedPayee',
            'referenceByParty',
        ]);

        $maySeeFreight = $this->freightPresentation->viewerMaySeeFreight($actor, $company, $branch);
        $effectiveGst = app(EffectiveGstConfigurationResolver::class)->resolve($company, $branch);
        $gstRatePercent = (float) ($effectiveGst->gstRateSnapshot['rate_percent'] ?? 0);
        $exemptionLimit = (float) $effectiveGst->gstExemptionLimit;
        $subtotalAmount = (float) $lorryReceipt->freight_total + (float) $lorryReceipt->additional_charges_total;
        $gstSummary = BiltyPrintConfig::calculatePrintGstSummary(
            subtotalAmount: $subtotalAmount,
            gstRatePercent: $gstRatePercent,
            exemptionLimit: $exemptionLimit,
            gstLiabilityBy: $lorryReceipt->gst_liability_by,
        );
        $printConfig = BiltyPrintConfig::normalizeConfig($branch->bilty_print_config);
        $copies = BiltyPrintConfig::copiesToPrint($printConfig, $lorryReceipt->freight_payment_term);

        return Inertia::render('branch/lorry-receipts/print', [
            'company' => [
                'id' => $company->id,
                'name' => $company->name,
                'gstin' => $company->gstin,
                'registered_address' => $company->registered_address,
                'mobile' => $company->mobile,
                'logo_url' => $company->logo_file_id !== null
                    ? route('branch.company.logo', absolute: false)
                    : null,
                'signature_url' => $company->signature_file_id !== null
                    ? route('branch.company.signature', absolute: false)
                    : null,
            ],
            'branch' => [
                'id' => $branch->id,
                'name' => $branch->name,
                'address' => $branch->address,
                'gstin' => $effectiveGst->gstin ?? $branch->gstin,
                'contact_number' => $branch->contact_number,
            ],
            'lorryReceipt' => $this->detailPayload($lorryReceipt, $maySeeFreight),
            'biltyPrintConfig' => $printConfig,
            'copies' => $copies,
            'gstSummary' => $maySeeFreight ? $gstSummary : null,
            'urls' => [
                'show' => route('branch.lorry-receipts.show', [$lorryReceipt], absolute: false),
            ],
        ]);
    }

    private function requestOrigin(Request $request): ?string
    {
        $context = trim($request->string('context')->toString());
        if ($context !== '') {
            return $context;
        }

        $origin = trim($request->string('origin')->toString());

        return $origin !== '' ? $origin : null;
    }

    private function assertPermission(User $actor, Company $company, Branch $branch, string $code): void
    {
        if (! $this->customerAllows($actor, $company, $branch, $code)) {
            abort(403, 'Not authorized for Lorry Receipt operation.');
        }
    }

    private function customerAllows(User $actor, Company $company, Branch $branch, string $code): bool
    {
        return $this->authorizer->allowsCustomer($actor, $code, $company, $branch);
    }

    private function assertLr(LorryReceipt $lorryReceipt, Company $company, Branch $branch): void
    {
        if ($lorryReceipt->company_id !== $company->id || $lorryReceipt->branch_id !== $branch->id) {
            abort(404);
        }
    }

    /**
     * @return array{
     *     can_view: bool,
     *     can_create: bool,
     *     can_edit: bool,
     *     can_cancel: bool,
     *     can_delete: bool
     * }
     */
    private function lrPermissions(User $actor, Company $company, Branch $branch, bool $maySeeFreight): array
    {
        return [
            'can_view' => $this->customerAllows($actor, $company, $branch, PermissionCodes::LR_VIEW),
            'can_create' => $this->customerAllows($actor, $company, $branch, PermissionCodes::LR_CREATE),
            'can_edit' => $this->customerAllows($actor, $company, $branch, PermissionCodes::LR_EDIT),
            'can_cancel' => $this->customerAllows($actor, $company, $branch, PermissionCodes::LR_CANCEL),
            'can_delete' => $this->customerAllows($actor, $company, $branch, PermissionCodes::LR_DELETE),
            'can_view_freight' => $maySeeFreight,
            'can_create_lorry_hire' => $this->customerAllows(
                $actor,
                $company,
                $branch,
                PermissionCodes::BROKER_LORRY_HIRE_CREATE,
            ),
            'can_manage_expenses' => $this->customerAllows(
                $actor,
                $company,
                $branch,
                PermissionCodes::TRIP_VIEW,
            ),
            'can_quick_create_catalogues' => (int) $actor->id === (int) $company->owner_user_id,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function validatedPayload(Request $request, bool $forUpdate = false): array
    {
        $rules = [
            'form_mode' => ['nullable', Rule::in([LrWorkflowContextResolver::FORM_TRUCK, LrWorkflowContextResolver::FORM_PARTLOAD])],
            'workflow_context' => ['nullable', Rule::enum(LrWorkflowContext::class)],
            'vehicle_id' => ['nullable', 'uuid'],
            'driver_party_id' => ['nullable', 'uuid'],
            'use_substitute_driver' => ['sometimes', 'boolean'],
            'substitute_driver_party_id' => ['nullable', 'uuid', 'required_if:use_substitute_driver,1,true'],
            'trip_type' => ['nullable', Rule::in(['one_way', 'round_trip', 'multi_point'])],
            'start_at' => ['nullable', 'date'],
            'expected_end_at' => ['nullable', 'date'],
            'planned_starting_odometer' => ['nullable', 'numeric', 'min:0'],
            'expected_distance' => ['nullable', 'numeric', 'min:0'],
            'planned_diesel_liters' => ['nullable', 'numeric', 'min:0'],
            'diesel_rate_per_liter' => ['nullable', 'numeric', 'min:0'],
            'diesel_budget' => ['nullable', 'numeric', 'min:0'],
            'planned_mileage_km_per_liter' => ['nullable', 'numeric', 'min:0'],
            'planned_driver_advance' => ['nullable', 'numeric', 'min:0'],
            'driver_advance_payment_mode' => ['nullable', Rule::in(['cash', 'bank'])],
            'driver_advance_bank_cash_account_id' => ['nullable', 'uuid'],
            'planning_notes' => ['nullable', 'string', 'max:2000'],
            'multi_point_pickups' => ['nullable', 'array'],
            'multi_point_pickups.*.station_id' => ['required', 'uuid'],
            'multi_point_pickups.*.consignor_party_id' => ['nullable', 'uuid'],
            'multi_point_pickups.*.goods_description' => ['nullable', 'string', 'max:255'],
            'multi_point_pickups.*.weight' => ['required', 'numeric', 'gt:0'],
            'multi_point_pickups.*.pickup_date' => ['required', 'date'],
            'multi_point_drops' => ['nullable', 'array'],
            'multi_point_drops.*.station_id' => ['required', 'uuid'],
            'multi_point_drops.*.consignee_party_id' => ['nullable', 'uuid'],
            'intended_payee_type' => ['nullable', Rule::in(['owner', 'agency'])],
            'intended_payee_party_id' => ['nullable', 'uuid'],
            'billing_customer_party_id' => ['required', 'uuid'],
            'lr_date' => ['nullable', 'date'],
            'from_text' => ['nullable', 'string', 'max:255'],
            'to_text' => ['nullable', 'string', 'max:255'],
            'from_station_id' => ['nullable', 'uuid'],
            'to_station_id' => ['nullable', 'uuid'],
            'consignor_party_id' => ['nullable', 'uuid'],
            'consignee_party_id' => ['nullable', 'uuid'],
            'goods_value' => ['nullable', 'numeric', 'min:0'],
            'external_gr_number' => ['nullable', 'string', 'max:100'],
            'client_invoice_number' => ['nullable', 'string', 'max:100'],
            'reference_by' => ['nullable', 'string', 'max:255'],
            'reference_by_party_id' => ['nullable', 'uuid'],
            'goods' => ['required', 'array', 'min:1'],
            'goods.*.goods_type_id' => ['nullable', 'uuid'],
            'goods.*.package_type_id' => ['nullable', 'uuid'],
            'goods.*.goods_description' => ['nullable', 'string', 'max:255'],
            'goods.*.package_count' => ['nullable', 'required_if:goods.*.freight_rate_type,'.FreightRateType::PerPackageUnit->value, 'integer', 'min:1'],
            'goods.*.actual_weight' => ['required', 'numeric', 'gt:0'],
            'goods.*.charged_weight' => ['required', 'numeric', 'gt:0'],
            // Historical rows may still carry per_kg / per_mt; UI options expose only the four new types.
            'goods.*.freight_rate_type' => ['required', Rule::enum(FreightRateType::class)],
            'goods.*.rate_semantics' => ['nullable', 'string', Rule::in(['weight_kg', 'weight_mt'])],
            'goods.*.freight_rate' => ['required', 'numeric', 'gt:0'],
            'goods.*.goods_value' => ['nullable', 'numeric', 'min:0'],
            'eway_bills' => ['nullable', 'array'],
            'eway_bills.*.ewb_number' => ['required', 'string', 'max:64'],
            'eway_bills.*.ewb_date' => ['nullable', 'date'],
            'eway_bills.*.valid_until' => ['required', 'date'],
            'additional_charges' => ['nullable', 'array'],
            'additional_charges.*.description' => ['required', 'string', 'max:255'],
            'additional_charges.*.amount' => ['required', 'numeric', 'gt:0'],
            'freight_payment_term' => ['nullable', Rule::enum(PartloadFreightPaymentTerm::class)],
            'gst_liability_by' => ['nullable', 'string', 'max:32'],
            'less_advance_received' => ['nullable', 'numeric', 'min:0'],
            'advance_payment_mode' => ['nullable', 'string', 'max:16'],
        ];

        if (! $forUpdate) {
            // Optional for internal callers; public UI omits number_mode — service infers from lr_number.
            $rules['number_mode'] = ['nullable', Rule::in(['auto', 'manual'])];
            $rules['lr_number'] = ['nullable', 'string', 'max:64'];
            $rules['context'] = ['nullable', 'string', 'max:32'];
            $rules['origin'] = ['nullable', 'string', 'max:32'];
        }

        return $request->validate($rules, [
            'goods.*.package_count.required_if' => 'Enter the No. of Units — it is required when the Rate Type is Per Unit.',
            'goods.*.package_count.integer' => 'No. of Units must be a whole number.',
            'goods.*.package_count.min' => 'No. of Units must be at least 1.',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function formOptions(Company $company, Branch $branch, User $actor, string $formMode): array
    {
        if ($formMode !== LrWorkflowContextResolver::FORM_TRUCK) {
            return $this->biltyFormOptions($company, $branch, null);
        }

        $ownershipFilter = [];
        foreach ($this->contextResolver->availableContexts($company, $actor, $branch) as $context) {
            if ($context === LrWorkflowContext::OwnFleet) {
                $ownershipFilter[] = VehicleOwnership::Own;
            }
            if ($context === LrWorkflowContext::Broker) {
                $ownershipFilter[] = VehicleOwnership::Market;
            }
        }

        return $this->biltyFormOptions($company, $branch, $ownershipFilter);
    }

    private function capabilities(): CompanyCapabilityResolver
    {
        return app(CompanyCapabilityResolver::class);
    }

    private function assertWorkflowContextMutable(Company $company, LrWorkflowContext $context): void
    {
        $capability = match ($context) {
            LrWorkflowContext::OwnFleet => CompanyCapabilities::OWNFLEET_LR,
            LrWorkflowContext::Broker => CompanyCapabilities::BROKER_LR,
            LrWorkflowContext::Partload => CompanyCapabilities::PARTLOAD_LR,
        };

        if (! $this->capabilities()->allowsMutate($company, $capability)) {
            abort(403, $this->capabilities()->denyMessage($company, $capability));
        }
    }

    private function canCreateLinkedBilty(User $actor, Company $company, Branch $branch): bool
    {
        return $this->customerAllows($actor, $company, $branch, PermissionCodes::BROKER_LINKED_BILTY_CREATE)
            && $this->capabilities()->allowsMutate($company, CompanyCapabilities::BROKER_LINKED_BILTIES)
            && in_array(LrWorkflowContext::Broker, $this->contextResolver->availableContexts($company, $actor, $branch), true);
    }

    /**
     * Direct Create LR control — never a Broker/OwnFleet/Partload chooser menu.
     *
     * @return array{
     *     mode: 'direct'|'blocked',
     *     label: string,
     *     url?: string,
     *     reason?: string
     * }
     */
    private function createActionPayload(
        Company $company,
        User $actor,
        Branch $branch,
    ): array {
        $resolution = $this->contextResolver->resolveForCreate($company, $actor, $branch, null);

        if ($resolution['status'] === 'blocked') {
            return [
                'mode' => 'blocked',
                'label' => 'Create LR',
                'reason' => $resolution['reason'],
            ];
        }

        $params = [];
        if ($resolution['form_mode'] === LrWorkflowContextResolver::FORM_PARTLOAD) {
            $params['context'] = 'partload';
        }

        return [
            'mode' => 'direct',
            'label' => 'Create LR',
            'url' => route('branch.lorry-receipts.create', $params, absolute: false),
        ];
    }

    /**
     * @return list<array{value: string, label: string}>
     */
    private function contextOptions(Company $company): array
    {
        $historical = $this->moduleEntitlements->historicalModules($company);
        $options = [];
        foreach ($historical as $module) {
            $context = $this->moduleEntitlements->toWorkflowContext($module);
            $options[] = [
                'value' => $context->value,
                'label' => $this->contextResolver->labelFor($context),
            ];
        }

        return $options;
    }

    /**
     * @return array<string, mixed>
     */
    private function listPayload(LorryReceipt $lr, bool $maySeeFreight, User $actor, Company $company, Branch $branch): array
    {
        $ownership = $lr->vehicle?->ownership;
        $linkedGroup = $lr->linkedBiltyMembership?->group;
        $loadingStation = $lr->fromStation !== null ? $lr->fromStation->name : $lr->from_text;
        $unloadingStation = $lr->toStation !== null ? $lr->toStation->name : $lr->to_text;
        $chargedWeight = '0.000';
        foreach ($lr->goodsRows as $row) {
            $weight = trim((string) ($row->charged_weight ?? '0'));
            if ($weight === '' || ! is_numeric($weight)) {
                continue;
            }
            $chargedWeight = bcadd($chargedWeight, $weight, 3);
        }

        return [
            'id' => $lr->id,
            'lr_number' => $lr->lr_number,
            'lr_date' => $lr->lr_date?->toDateString(),
            'workflow_context' => $lr->workflow_context->value,
            'status' => $lr->status->value,
            'status_label' => $lr->status->label(),
            'from_text' => $lr->from_text,
            'to_text' => $lr->to_text,
            'loading_station' => $loadingStation,
            'unloading_station' => $unloadingStation,
            'vehicle_registration' => $lr->vehicle?->registration_number,
            'vehicle_ownership' => $ownership?->value,
            'vehicle_ownership_label' => $ownership === VehicleOwnership::Own
                ? 'Own'
                : ($ownership === VehicleOwnership::Market ? 'Market' : null),
            'billing_customer_name' => $lr->billingCustomer?->name,
            'charged_weight_total' => $chargedWeight,
            'freight_total' => $this->freightPresentation->presentAmount($lr->freight_total, $maySeeFreight),
            'additional_charges_total' => $this->freightPresentation->presentAmount($lr->additional_charges_total, $maySeeFreight),
            'consignor_name' => $lr->consignor?->name,
            'consignee_name' => $lr->consignee?->name,
            'linked_group' => $linkedGroup === null ? null : [
                'id' => $linkedGroup->id,
                'group_number' => $linkedGroup->group_number,
                'show_url' => route('branch.broker.linked-bilties.show', [$linkedGroup], absolute: false),
            ],
            'primary_operation' => $this->primaryOperationAction($lr, $actor, $company, $branch),
            'show_url' => route('branch.lorry-receipts.show', [$lr], absolute: false),
            'edit_url' => $lr->status === LrStatus::Pending
                ? route('branch.lorry-receipts.edit', [$lr], absolute: false)
                : null,
            'cancel_url' => $lr->status !== LrStatus::Cancelled
                && $lr->status !== LrStatus::Delivered
                && $lr->status !== LrStatus::Invoiced
                && $lr->delivered_at === null
                && $this->customerAllows($actor, $company, $branch, PermissionCodes::LR_CANCEL)
                && app(CompositeLrDependencyGuard::class)->blockersForCancel($lr) === []
                ? route('branch.lorry-receipts.cancel', [$lr], absolute: false)
                : null,
            'print_url' => route('branch.lorry-receipts.print', [$lr], absolute: false),
            'destroy_url' => $lr->status === LrStatus::Pending
                && $this->customerAllows($actor, $company, $branch, PermissionCodes::LR_DELETE)
                ? route('branch.lorry-receipts.destroy', [$lr], absolute: false)
                : null,
        ];
    }

    /**
     * @return array{
     *     label: string,
     *     url: string,
     *     kind: string,
     *     expenses_url?: string,
     *     change_status_url?: string|null,
     *     next_status?: string|null,
     *     default_starting_odometer?: string|null,
     *     invoice_create_url?: string|null,
     *     invoice_show_url?: string|null,
     *     invoice_number?: string|null,
     *     destroy_url?: string
     * }|null
     */
    private function primaryOperationAction(LorryReceipt $lr, User $actor, Company $company, Branch $branch): ?array
    {
        if ($lr->status === LrStatus::Cancelled) {
            return null;
        }

        if ($lr->workflow_context === LrWorkflowContext::OwnFleet) {
            $trip = $lr->trip;
            if ($trip === null) {
                return null;
            }

            $capabilities = app(CompanyCapabilityResolver::class);
            if (
                ! $capabilities->allowsRead($company, CompanyCapabilities::OWNFLEET_TRIPS)
                || ! $this->customerAllows($actor, $company, $branch, PermissionCodes::TRIP_VIEW)
            ) {
                return null;
            }

            $nextStatus = match ($lr->status) {
                LrStatus::Pending => LrStatus::InProgress->value,
                LrStatus::InProgress => LrStatus::Delivered->value,
                default => null,
            };

            $activeInvoice = $this->activeTripInvoice($lr);
            $canViewInvoice = $capabilities->allowsRead($company, CompanyCapabilities::OWNFLEET_INVOICES)
                && $this->customerAllows($actor, $company, $branch, PermissionCodes::INVOICE_VIEW);
            $canCreateInvoice = $activeInvoice === null
                && $trip->status === TripStatus::Completed
                && $lr->billing_customer_party_id !== null
                && $capabilities->allowsMutate($company, CompanyCapabilities::OWNFLEET_INVOICES)
                && $this->customerAllows($actor, $company, $branch, PermissionCodes::INVOICE_CREATE);

            return [
                'kind' => 'manage_expenses',
                'label' => 'Manage Expenses',
                'url' => route('branch.trips.expenses', [$trip], absolute: false),
                'expenses_url' => route('branch.trips.expenses', [$trip], absolute: false),
                'change_status_url' => $nextStatus !== null
                    && $capabilities->allowsMutate($company, CompanyCapabilities::OWNFLEET_LR)
                    ? route('branch.lorry-receipts.change-status', [$lr], absolute: false)
                    : null,
                'next_status' => $nextStatus,
                'default_starting_odometer' => $nextStatus === LrStatus::InProgress->value && $trip->planned_starting_odometer !== null
                    ? (string) $trip->planned_starting_odometer
                    : null,
                'invoice_create_url' => $canCreateInvoice
                    ? route('branch.trip-invoices.create', ['lorry_receipt_id' => $lr->id], absolute: false)
                    : null,
                'invoice_show_url' => $activeInvoice !== null && $canViewInvoice
                    ? route('branch.trip-invoices.show', [$activeInvoice], absolute: false)
                    : null,
                'invoice_number' => $activeInvoice !== null && $canViewInvoice
                    ? $activeInvoice->invoice_number
                    : null,
            ];
        }

        if ($lr->workflow_context === LrWorkflowContext::Broker) {
            $capabilities = app(CompanyCapabilityResolver::class);
            $hire = $lr->lorryHire;
            if ($hire !== null) {
                if (
                    ! $capabilities->allowsRead($company, CompanyCapabilities::BROKER_LORRY_HIRE)
                    || ! $this->customerAllows($actor, $company, $branch, PermissionCodes::BROKER_LORRY_HIRE_VIEW)
                ) {
                    return null;
                }

                return [
                    'kind' => 'view_lorry_hire',
                    'label' => 'View Lorry Hire',
                    'url' => route('branch.broker.lorry-hires.show', [$hire], absolute: false),
                ];
            }

            if (
                $capabilities->allowsMutate($company, CompanyCapabilities::BROKER_LORRY_HIRE)
                && in_array($lr->status, [LrStatus::Pending, LrStatus::InProgress], true)
                && $lr->vehicle?->ownership === VehicleOwnership::Market
                && $this->customerAllows($actor, $company, $branch, PermissionCodes::BROKER_LORRY_HIRE_CREATE)
            ) {
                return [
                    'kind' => 'create_lorry_hire',
                    'label' => 'Create Lorry Hire',
                    'url' => route('branch.broker.lorry-hires.create-from-lr', [$lr], absolute: false),
                ];
            }
        }

        return null;
    }

    /**
     * @return array<string, mixed>
     */
    private function detailPayload(LorryReceipt $lr, bool $maySeeFreight): array
    {
        return [
            'id' => $lr->id,
            'lr_number' => $lr->lr_number,
            'lr_date' => $lr->lr_date?->toDateString(),
            'workflow_context' => $lr->workflow_context->value,
            'status' => $lr->status->value,
            'status_label' => $lr->status->label(),
            'from_text' => $lr->from_text,
            'to_text' => $lr->to_text,
            'from_station_id' => $lr->from_station_id,
            'to_station_id' => $lr->to_station_id,
            'from_station_name' => $lr->fromStation?->name,
            'to_station_name' => $lr->toStation?->name,
            'consignor_party_id' => $lr->consignor_party_id,
            'consignee_party_id' => $lr->consignee_party_id,
            'vehicle_id' => $lr->vehicle_id,
            'driver_party_id' => $lr->driver_party_id,
            'driver_name' => $lr->driver?->name,
            'intended_payee_type' => $lr->intended_payee_type,
            'intended_payee_party_id' => $lr->intended_payee_party_id,
            'intended_payee_party_name' => $lr->intendedPayee?->name,
            'intended_payee_contact_number' => $lr->intendedPayee?->contact_number,
            'billing_customer_party_id' => $lr->billing_customer_party_id,
            'billing_customer_name' => $lr->billingCustomer?->name,
            'consignor_name' => $lr->consignor?->name,
            'consignee_name' => $lr->consignee?->name,
            'vehicle_registration' => $lr->vehicle?->registration_number,
            'trip_planning' => $lr->relationLoaded('trip') && $lr->trip !== null
                ? $this->tripSummaryPayload($lr->trip, $maySeeFreight)
                : null,
            'goods_value' => $lr->goods_value,
            'external_gr_number' => $lr->external_gr_number,
            'client_invoice_number' => $lr->client_invoice_number,
            'reference_by' => $lr->reference_by,
            'reference_by_party_id' => $lr->reference_by_party_id,
            'reference_by_party_name' => $lr->referenceByParty?->name,
            'freight_total' => $this->freightPresentation->presentAmount($lr->freight_total, $maySeeFreight),
            'additional_charges_total' => $this->freightPresentation->presentAmount($lr->additional_charges_total, $maySeeFreight),
            'freight_payment_term' => $lr->freight_payment_term?->value,
            'freight_payment_term_label' => $lr->freight_payment_term?->label(),
            'gst_liability_by' => $lr->gst_liability_by,
            'less_advance_received' => $this->freightPresentation->presentAmount($lr->less_advance_received, $maySeeFreight),
            'advance_payment_mode' => $lr->advance_payment_mode,
            'delivered_at' => $lr->delivered_at?->toIso8601String(),
            'cancelled_at' => $lr->cancelled_at?->toIso8601String(),
            'cancellation_remark' => $lr->cancellation_remark,
            'goods' => $lr->goodsRows->map(function (LrGoodsRow $row) use ($maySeeFreight): array {
                $description = $row->goods_description;
                $typeName = $row->goodsType?->name;

                return [
                    'id' => $row->id,
                    'position' => $row->position,
                    'goods_type_id' => $row->goods_type_id,
                    'package_type_id' => $row->package_type_id,
                    'goods_type_name' => $typeName,
                    'goods_description' => $description,
                    'goods_label' => filled($description)
                        ? (string) $description
                        : ($typeName ?? 'Goods'),
                    'package_count' => $row->package_count,
                    'actual_weight' => $row->actual_weight,
                    'charged_weight' => $row->charged_weight,
                    'freight_rate_type' => $row->freight_rate_type->value,
                    'rate_semantics' => $row->rate_semantics->value,
                    'freight_rate' => $this->freightPresentation->presentRate($row->freight_rate, $maySeeFreight),
                    'freight_amount' => $this->freightPresentation->presentAmount($row->freight_amount, $maySeeFreight),
                    'goods_value' => $row->goods_value,
                ];
            })->values()->all(),
            'eway_bills' => $lr->ewayBills->map(function (LrEwayBill $bill): array {
                return [
                    'id' => $bill->id,
                    'ewb_number' => $bill->ewb_number,
                    'ewb_date' => $bill->ewb_date?->toDateString(),
                    'valid_until' => $bill->valid_until?->toDateString(),
                    'valid_until_formatted' => $bill->valid_until?->format('d-M-Y'),
                ];
            })->values()->all(),
            'additional_charges' => $lr->additionalCharges->map(function (LrAdditionalCharge $charge) use ($maySeeFreight): array {
                return [
                    'id' => $charge->id,
                    'description' => $charge->description,
                    'amount' => $this->freightPresentation->presentAmount($charge->amount, $maySeeFreight),
                ];
            })->values()->all(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function tripSummaryPayload(Trip $trip, bool $maySeeFreight): array
    {
        $timezone = filled($trip->company?->timezone) ? (string) $trip->company->timezone : 'Asia/Kolkata';
        $hasRecordedAdvance = DriverAdvanceEntry::query()
            ->where('company_id', $trip->company_id)
            ->where('trip_id', $trip->id)
            ->where('entry_type', 'advance')
            ->whereNull('deleted_at')
            ->exists();

        return [
            'id' => $trip->id,
            'status' => $trip->status->value,
            'trip_type' => $trip->trip_type ?? 'one_way',
            'driver_party_id' => $trip->driver_party_id,
            'driver_name' => $trip->driver?->name,
            'primary_driver_party_id' => $trip->primary_driver_party_id,
            'primary_driver_name' => $trip->primaryDriver?->name,
            'substitute_driver_party_id' => $trip->substitute_driver_party_id,
            'substitute_driver_name' => $trip->substituteDriver?->name,
            'use_substitute_driver' => $trip->substitute_driver_party_id !== null,
            'is_substitute_driver' => $trip->substitute_driver_party_id !== null,
            'start_at' => $trip->start_at?->timezone($timezone)->format('Y-m-d\TH:i'),
            'expected_end_at' => $trip->expected_end_at?->timezone($timezone)->format('Y-m-d\TH:i'),
            'planned_starting_odometer' => $trip->planned_starting_odometer !== null ? (string) $trip->planned_starting_odometer : null,
            'expected_distance' => $trip->expected_distance !== null ? (string) $trip->expected_distance : null,
            'planned_diesel_liters' => $trip->planned_diesel_liters !== null ? (string) $trip->planned_diesel_liters : null,
            'diesel_rate_per_liter' => $this->freightPresentation->presentAmount($trip->diesel_rate_per_liter, $maySeeFreight),
            'diesel_budget' => $this->freightPresentation->presentAmount($trip->diesel_budget, $maySeeFreight),
            'planned_mileage_km_per_liter' => $trip->planned_mileage_km_per_liter !== null ? (string) $trip->planned_mileage_km_per_liter : null,
            'planned_driver_advance' => $this->freightPresentation->presentAmount($trip->planned_driver_advance, $maySeeFreight),
            'planning_notes' => $trip->planning_notes,
            'has_recorded_advance' => $hasRecordedAdvance,
            'multi_point_pickups' => $trip->relationLoaded('pickups')
                ? $trip->pickups->map(fn ($p): array => [
                    'id' => $p->id,
                    'station_id' => $p->station_id,
                    'station_name' => $p->station?->name,
                    'consignor_party_id' => $p->consignor_party_id,
                    'weight' => (string) $p->weight,
                    'pickup_date' => $p->pickup_date->toDateString(),
                    'goods_description' => $p->goods_description,
                ])->values()->all()
                : [],
            'multi_point_drops' => $trip->relationLoaded('drops')
                ? $trip->drops->map(fn ($d): array => [
                    'id' => $d->id,
                    'station_id' => $d->station_id,
                    'station_name' => $d->station?->name,
                    'consignee_party_id' => $d->consignee_party_id,
                ])->values()->all()
                : [],
            'show_url' => route('branch.trips.show', [$trip], absolute: false),
            'expenses_url' => route('branch.trips.expenses', [$trip], absolute: false),
            'multi_point_url' => route('branch.trips.multi-point', [$trip], absolute: false),
        ];
    }

    private function activeTripInvoice(LorryReceipt $lr): ?TripInvoice
    {
        if (! $lr->relationLoaded('tripInvoiceLines')) {
            return null;
        }

        foreach ($lr->tripInvoiceLines as $line) {
            if ($line->deleted_at !== null) {
                continue;
            }
            $invoice = $line->invoice;
            if ($invoice !== null && $invoice->deleted_at === null && $invoice->status !== TripInvoiceStatus::Cancelled) {
                return $invoice;
            }
        }

        return null;
    }
}
