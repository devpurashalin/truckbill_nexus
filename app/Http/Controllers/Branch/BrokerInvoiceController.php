<?php

namespace App\Http\Controllers\Branch;

use App\Domains\Broker\Enums\BrokerInvoiceStatus;
use App\Domains\Broker\Exceptions\BrokerAuthorizationException;
use App\Domains\Broker\Exceptions\BrokerConflictException;
use App\Domains\Broker\Exceptions\BrokerDomainException;
use App\Domains\Broker\Invoice\BrokerInvoiceService;
use App\Domains\Broker\Invoice\Enums\BrokerInvoicePaymentStatus;
use App\Domains\Company\CompanyAccessService;
use App\Domains\Rbac\PermissionAuthorizer;
use App\Domains\Rbac\PermissionCodes;
use App\Http\Controllers\Branch\Concerns\AuthorizesBranchPanel;
use App\Http\Controllers\Controller;
use App\Models\BankCashAccount;
use App\Models\Branch;
use App\Models\BrokerInvoice;
use App\Models\BrokerInvoicePayment;
use App\Models\Company;
use App\Models\LorryReceipt;
use App\Models\Party;
use App\Models\User;
use App\Support\Presentation\FreightAmountPresentation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class BrokerInvoiceController extends Controller
{
    use AuthorizesBranchPanel;

    public function __construct(
        private readonly CompanyAccessService $access,
        private readonly PermissionAuthorizer $authorizer,
        private readonly BrokerInvoiceService $invoices,
        private readonly FreightAmountPresentation $freightPresentation,
    ) {}

    public function index(Request $request, Company $company, Branch $branch): RedirectResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::BROKER_INVOICE_VIEW);

        return redirect()->route('branch.invoices.index', array_merge(
            $request->query(),
            ['source' => 'broker'],
        ));
    }

    public function create(Request $request, Company $company, Branch $branch): Response
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::BROKER_INVOICE_CREATE);

        $maySeeFreight = $this->freightPresentation->viewerMaySeeFreight($actor, $company, $branch);
        $billingCustomerId = $request->string('billing_customer_party_id')->toString() ?: null;

        $eligible = $this->invoices->listEligibleLorryReceipts($company, $branch, $billingCustomerId);

        $selectedCustomerIds = array_values(array_unique(array_filter(array_merge(
            $billingCustomerId ? [$billingCustomerId] : [],
            $eligible['with_memo']->pluck('billing_customer_party_id')->filter()->all(),
            $eligible['without_memo']->pluck('billing_customer_party_id')->filter()->all(),
        ))));

        $customers = $selectedCustomerIds === []
            ? []
            : Party::query()
                ->where('company_id', $company->id)
                ->whereIn('id', $selectedCustomerIds)
                ->whereNull('deleted_at')
                ->orderBy('name')
                ->get(['id', 'name'])
                ->map(fn (Party $party): array => ['id' => $party->id, 'name' => $party->name])
                ->values()
                ->all();

        return Inertia::render('broker/invoices/create', [
            'filters' => ['billing_customer_party_id' => $billingCustomerId],
            'billingCustomers' => $customers,
            'creditDays' => BrokerInvoice::DEFAULT_CREDIT_DAYS,
            'eligibleWithMemo' => $eligible['with_memo']->map(fn (LorryReceipt $lr) => $this->eligiblePayload($lr, $maySeeFreight))->values()->all(),
            'eligibleWithoutMemo' => $eligible['without_memo']->map(fn (LorryReceipt $lr) => $this->eligiblePayload($lr, $maySeeFreight))->values()->all(),
            'permissions' => $this->invoicePermissions($actor, $company, $branch, $maySeeFreight),
            'urls' => [
                'index' => route('branch.broker.invoices.index', absolute: false),
                'store' => route('branch.broker.invoices.store', absolute: false),
                'preview' => route('branch.broker.invoices.preview', absolute: false),
                'filter' => route('branch.broker.invoices.create', absolute: false),
                'parties_options' => route('branch.parties.options', absolute: false),
            ],
        ]);
    }

    public function createCustom(Request $request, Company $company, Branch $branch): Response
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::BROKER_INVOICE_CREATE);

        $maySeeFreight = $this->freightPresentation->viewerMaySeeFreight($actor, $company, $branch);

        $customers = Party::query()
            ->where('company_id', $company->id)
            ->whereNull('deleted_at')
            ->whereHas('roles', fn ($q) => $q->where('role', 'customer')->whereNull('deactivated_at'))
            ->orderBy('name')
            ->limit(100)
            ->get(['id', 'name'])
            ->map(fn (Party $party): array => ['id' => $party->id, 'name' => $party->name])
            ->values()
            ->all();

        return Inertia::render('broker/invoices/custom-create', [
            'billingCustomers' => $customers,
            'creditDays' => BrokerInvoice::DEFAULT_CREDIT_DAYS,
            'typeOptions' => [
                ['value' => 'rate_difference', 'label' => 'Rate Difference'],
                ['value' => 'shortage_damage', 'label' => 'Shortage / Damage'],
            ],
            'permissions' => $this->invoicePermissions($actor, $company, $branch, $maySeeFreight),
            'urls' => [
                'index' => route('branch.invoices.index', ['source' => 'broker'], absolute: false),
                'store' => route('branch.broker.custom-invoices.store', absolute: false),
                'lr_lookup' => route('branch.broker.custom-invoices.lr-by-number', absolute: false),
                'parties_options' => route('branch.parties.options', absolute: false),
            ],
        ]);
    }

    public function lrByNumber(Request $request, Company $company, Branch $branch): JsonResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::BROKER_INVOICE_CREATE);

        $validated = $request->validate([
            'lr_number' => ['required', 'string', 'max:64'],
        ]);

        $lr = $this->invoices->lookupByLrNumber($company, $branch, (string) $validated['lr_number']);
        if ($lr === null) {
            return response()->json([
                'success' => false,
                'message' => 'Lorry Receipt not found in this branch.',
            ], 404);
        }

        return response()->json([
            'success' => true,
            'lr' => [
                'id' => $lr->id,
                'lr_number' => $lr->lr_number,
                'lr_date' => $lr->lr_date?->toDateString(),
                'from_text' => $lr->from_text,
                'to_text' => $lr->to_text,
            ],
            'customer' => $lr->billingCustomer !== null ? [
                'id' => $lr->billingCustomer->id,
                'name' => $lr->billingCustomer->name,
            ] : null,
        ]);
    }

    public function storeCustom(Request $request, Company $company, Branch $branch): RedirectResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::BROKER_INVOICE_CREATE);

        $validated = $request->validate([
            'custom_invoice_type' => ['required', 'string', 'in:rate_difference,shortage_damage'],
            'lr_number' => ['required', 'string', 'max:64'],
            'billing_customer_party_id' => ['required', 'uuid'],
            'amount' => ['required', 'numeric', 'gt:0', 'max:999999999.99'],
            'manual_invoice_number' => ['nullable', 'string', 'max:64'],
            'invoice_date' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date'],
            'portal_rate' => ['nullable', 'numeric', 'min:0'],
            'diff' => ['nullable', 'numeric'],
            'damage_qty' => ['nullable', 'numeric', 'min:0'],
            'damage_rate' => ['nullable', 'numeric', 'min:0'],
            'shortage_qty' => ['nullable', 'numeric', 'min:0'],
            'remark' => ['nullable', 'string', 'max:2000'],
        ]);

        try {
            $invoice = $this->invoices->createCustomInvoice($company, $branch, $actor, $validated);
        } catch (BrokerAuthorizationException|ValidationException $e) {
            throw $e;
        } catch (BrokerConflictException|BrokerDomainException $e) {
            throw ValidationException::withMessages(['custom_invoice_type' => $e->getMessage()]);
        }

        return redirect()
            ->route('branch.invoices.index', ['source' => 'broker'])
            ->with('success', 'Custom invoice '.$invoice->invoice_number.' created.');
    }

    public function eligibleLrs(Request $request, Company $company, Branch $branch): JsonResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::BROKER_INVOICE_VIEW);

        $rawMemos = $request->input('memo_numbers', $request->input('memo_ids', []));
        if (is_string($rawMemos)) {
            $rawMemos = explode(',', $rawMemos);
        }

        $memoNumbers = is_array($rawMemos)
            ? array_values(array_filter(array_map(
                static fn (mixed $v): string => trim((string) $v),
                $rawMemos,
            ), static fn (string $v): bool => $v !== ''))
            : [];

        if ($memoNumbers === []) {
            return response()->json([]);
        }

        $maySeeFreight = $this->freightPresentation->viewerMaySeeFreight($actor, $company, $branch);
        $customerId = $request->string('customer_id')->toString() ?: null;
        $excludeInvoiceId = $request->string('invoice_id')->toString() ?: null;

        $grouped = $this->invoices->listEligibleByMemos(
            $company,
            $branch,
            $memoNumbers,
            $customerId,
            $excludeInvoiceId,
        );

        $result = [];
        foreach ($grouped as $memo => $receipts) {
            $result[$memo] = $receipts->map(function (LorryReceipt $lr) use ($maySeeFreight, $memo): array {
                return [
                    'id' => $lr->id,
                    'lr_number' => $lr->lr_number,
                    'memo_number' => $lr->delivery->memo_number ?? $memo,
                    'from_location' => $lr->from_text,
                    'to_location' => $lr->to_text,
                    'consignor' => $lr->consignor->name ?? '',
                    'consignee' => $lr->consignee->name ?? '',
                    'lr_date' => $lr->lr_date?->toDateString(),
                    'freight_total' => $this->freightPresentation->presentAmount($lr->freight_total, $maySeeFreight),
                    'amount' => $maySeeFreight ? (float) $lr->freight_total : null,
                    'vehicle_registration' => $lr->vehicle->registration_number ?? '',
                ];
            })->values()->all();
        }

        return response()->json($result);
    }

    public function numbers(Request $request, Company $company, Branch $branch): JsonResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::BROKER_INVOICE_VIEW);

        $customerId = $request->string('customer_id')->toString() ?: null;

        $rows = $this->invoices->companyInvoiceNumbers($company, $branch, $customerId)
            ->map(fn (BrokerInvoice $invoice): array => [
                'id' => $invoice->id,
                'invoice_number' => $invoice->invoice_number,
                'manual_invoice_number' => $invoice->manual_invoice_number,
                'billing_customer_party_id' => $invoice->billing_customer_party_id,
            ])
            ->values()
            ->all();

        return response()->json($rows);
    }

    public function preview(Request $request, Company $company, Branch $branch): JsonResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::BROKER_INVOICE_CREATE);

        $validated = $request->validate([
            'lorry_receipt_ids' => ['required', 'array', 'min:1'],
            'lorry_receipt_ids.*' => ['uuid'],
        ]);

        $maySeeFreight = $this->freightPresentation->viewerMaySeeFreight($actor, $company, $branch);
        $preview = $this->invoices->previewAmounts($company, $branch, $validated['lorry_receipt_ids']);

        return response()->json([
            'freight_total' => $this->freightPresentation->presentAmount($preview['freight_total'], $maySeeFreight),
            'charges_total' => $this->freightPresentation->presentAmount($preview['charges_total'], $maySeeFreight),
            'shortage_damage_total' => $this->freightPresentation->presentAmount($preview['shortage_damage_total'], $maySeeFreight),
            'taxable_total' => $this->freightPresentation->presentAmount($preview['taxable_total'], $maySeeFreight),
            'gst_amount' => $this->freightPresentation->presentAmount($preview['gst_amount'], $maySeeFreight),
            'cgst_amount' => $this->freightPresentation->presentAmount($preview['cgst_amount'], $maySeeFreight),
            'sgst_amount' => $this->freightPresentation->presentAmount($preview['sgst_amount'], $maySeeFreight),
            'igst_amount' => $this->freightPresentation->presentAmount($preview['igst_amount'], $maySeeFreight),
            'cgst_rate' => $preview['cgst_rate'] ?? null,
            'sgst_rate' => $preview['sgst_rate'] ?? null,
            'igst_rate' => $preview['igst_rate'] ?? null,
            'supply_type' => $preview['supply_type'] ?? null,
            'tax_liability' => $preview['tax_liability'] ?? null,
            'invoice_total' => $this->freightPresentation->presentAmount($preview['invoice_total'], $maySeeFreight),
            'supplier_gstin' => data_get($preview['gst_rate_snapshot'], 'supplier_gstin'),
            'supplier_state' => data_get($preview['gst_rate_snapshot'], 'supplier_state'),
            'billing_customer' => $preview['billing_customer'] === null ? null : [
                'name' => $preview['billing_customer']->name,
                'gstin' => $preview['billing_customer']->gstin,
                'address' => $preview['billing_customer']->address,
                'state' => $preview['billing_customer']->state,
            ],
            'lines' => collect($preview['lines'])->map(fn (array $line): array => [
                'lorry_receipt_id' => $line['lorry_receipt_id'],
                'lr_number' => $line['lr_number'],
                'freight_amount' => $this->freightPresentation->presentAmount($line['freight_amount'], $maySeeFreight),
                'charges_amount' => $this->freightPresentation->presentAmount($line['charges_amount'], $maySeeFreight),
                'shortage_damage_amount' => $this->freightPresentation->presentAmount($line['shortage_damage_amount'], $maySeeFreight),
                'line_total' => $this->freightPresentation->presentAmount($line['line_total'], $maySeeFreight),
            ])->values()->all(),
        ]);
    }

    public function store(Request $request, Company $company, Branch $branch): RedirectResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::BROKER_INVOICE_CREATE);

        $validated = $request->validate([
            'billing_customer_party_id' => ['required', 'uuid'],
            'lorry_receipt_ids' => ['required_without:memo_numbers', 'array', 'min:1'],
            'lorry_receipt_ids.*' => ['uuid'],
            'memo_numbers' => ['required_without:lorry_receipt_ids', 'array', 'min:1'],
            'memo_numbers.*' => ['string', 'max:64'],
            'manual_invoice_number' => ['nullable', 'string', 'max:64'],
            'invoice_date' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date'],
            'remark' => ['nullable', 'string', 'max:500'],
        ]);

        try {
            $invoice = $this->invoices->createInvoice($company, $branch, $actor, $validated);
        } catch (BrokerAuthorizationException|ValidationException $e) {
            throw $e;
        } catch (BrokerConflictException|BrokerDomainException $e) {
            throw ValidationException::withMessages(['lorry_receipt_ids' => $e->getMessage()]);
        }

        return redirect()->route('branch.broker.invoices.show', [$invoice])
            ->with('success', 'Invoice created successfully.');
    }

    public function show(Request $request, BrokerInvoice $brokerInvoice, Company $company, Branch $branch): Response|JsonResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertInvoiceTenant($brokerInvoice, $company, $branch);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::BROKER_INVOICE_VIEW);

        $brokerInvoice->load(['lines.lorryReceipt', 'lines.lorryHire', 'payments', 'billingCustomer']);

        $maySeeFreight = $this->freightPresentation->viewerMaySeeFreight($actor, $company, $branch);
        $payload = $this->detailPayload($brokerInvoice, $maySeeFreight);

        if ($request->wantsJson() && ! $request->header('X-Inertia')) {
            return response()->json($payload);
        }

        return Inertia::render('broker/invoices/show', [
            'invoice' => $payload,
            'permissions' => $this->invoicePermissions($actor, $company, $branch, $maySeeFreight, $brokerInvoice),
            'bankCashAccounts' => BankCashAccount::query()
                ->where('company_id', $company->id)
                ->where('is_active', true)
                ->orderBy('name')
                ->get(['id', 'name', 'account_kind'])
                ->map(fn (BankCashAccount $row): array => [
                    'id' => $row->id,
                    'label' => $row->name.' ('.$row->account_kind.')',
                ])
                ->values()
                ->all(),
            'urls' => [
                'index' => route('branch.broker.invoices.index', absolute: false),
                'edit' => route('branch.broker.invoices.edit', [$brokerInvoice], absolute: false),
                'destroy' => route('branch.broker.invoices.destroy', [$brokerInvoice], absolute: false),
                'cancel' => route('branch.broker.invoices.cancel', [$brokerInvoice], absolute: false),
                'payment' => route('branch.broker.invoices.payments.store', [$brokerInvoice], absolute: false),
                'print' => route('branch.broker.invoices.print', [$brokerInvoice], absolute: false),
            ],
        ]);
    }

    public function edit(Request $request, BrokerInvoice $brokerInvoice, Company $company, Branch $branch): Response
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertInvoiceTenant($brokerInvoice, $company, $branch);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::BROKER_INVOICE_EDIT);

        $brokerInvoice->load(['lines.lorryReceipt', 'billingCustomer', 'payments']);
        $maySeeFreight = $this->freightPresentation->viewerMaySeeFreight($actor, $company, $branch);

        $eligible = $this->invoices->listEligibleLorryReceipts(
            $company,
            $branch,
            $brokerInvoice->billing_customer_party_id,
            $brokerInvoice->id,
        );

        $selectedLrIds = $brokerInvoice->lines
            ->pluck('lorry_receipt_id')
            ->filter()
            ->map(fn (mixed $id): string => (string) $id)
            ->values()
            ->all();

        return Inertia::render('broker/invoices/edit', [
            'invoice' => $this->detailPayload($brokerInvoice, $maySeeFreight),
            'selectedLorryReceiptIds' => $selectedLrIds,
            'eligibleWithMemo' => $eligible['with_memo']->map(fn (LorryReceipt $lr) => $this->eligiblePayload($lr, $maySeeFreight))->values()->all(),
            'eligibleWithoutMemo' => $eligible['without_memo']->map(fn (LorryReceipt $lr) => $this->eligiblePayload($lr, $maySeeFreight))->values()->all(),
            'permissions' => $this->invoicePermissions($actor, $company, $branch, $maySeeFreight, $brokerInvoice),
            'urls' => [
                'show' => route('branch.broker.invoices.show', [$brokerInvoice], absolute: false),
                'index' => route('branch.broker.invoices.index', absolute: false),
                'update' => route('branch.broker.invoices.update', [$brokerInvoice], absolute: false),
                'destroy' => route('branch.broker.invoices.destroy', [$brokerInvoice], absolute: false),
                'preview' => route('branch.broker.invoices.preview', absolute: false),
            ],
        ]);
    }

    public function update(Request $request, BrokerInvoice $brokerInvoice, Company $company, Branch $branch): RedirectResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertInvoiceTenant($brokerInvoice, $company, $branch);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::BROKER_INVOICE_EDIT);

        $validated = $request->validate([
            'manual_invoice_number' => ['nullable', 'string', 'max:64'],
            'invoice_date' => ['required', 'date'],
            'due_date' => ['nullable', 'date'],
            'lorry_receipt_ids' => ['sometimes', 'array', 'min:1'],
            'lorry_receipt_ids.*' => ['uuid'],
            'memo_numbers' => ['sometimes', 'array', 'min:1'],
            'memo_numbers.*' => ['string', 'max:64'],
            'remark' => ['nullable', 'string', 'max:500'],
        ]);

        try {
            $this->invoices->updateInvoice($brokerInvoice, $actor, $validated);
        } catch (BrokerAuthorizationException|ValidationException $e) {
            throw $e;
        } catch (BrokerConflictException|BrokerDomainException $e) {
            return redirect()
                ->back()
                ->with('error', $e->getMessage())
                ->withErrors(['invoice' => $e->getMessage()]);
        }

        return redirect()
            ->route('branch.broker.invoices.show', [$brokerInvoice])
            ->with('success', 'Invoice updated successfully.');
    }

    public function destroy(Request $request, BrokerInvoice $brokerInvoice, Company $company, Branch $branch): RedirectResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertInvoiceTenant($brokerInvoice, $company, $branch);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::BROKER_INVOICE_CANCEL);

        $validated = $request->validate([
            'delete_remark' => ['required', 'string', 'max:500'],
        ]);

        try {
            $this->invoices->softDelete($brokerInvoice, $actor, $validated['delete_remark']);
        } catch (BrokerAuthorizationException|ValidationException $e) {
            throw $e;
        } catch (BrokerConflictException|BrokerDomainException $e) {
            return redirect()
                ->back()
                ->with('error', $e->getMessage())
                ->withErrors(['delete_remark' => $e->getMessage()]);
        }

        return redirect()
            ->route('branch.invoices.index', ['source' => 'broker'])
            ->with('success', 'Invoice deleted.');
    }

    public function print(Request $request, BrokerInvoice $brokerInvoice, Company $company, Branch $branch): Response
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertInvoiceTenant($brokerInvoice, $company, $branch);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::BROKER_INVOICE_PRINT);

        $brokerInvoice->load(['lines.lorryReceipt', 'payments', 'billingCustomer']);
        $maySeeFreight = $this->freightPresentation->viewerMaySeeFreight($actor, $company, $branch);

        $snapshotGstin = data_get($brokerInvoice->gst_rate_snapshot, 'supplier_gstin');

        return Inertia::render('broker/invoices/print', [
            'invoice' => $this->detailPayload($brokerInvoice, $maySeeFreight),
            'company' => [
                'name' => $company->name,
                // Prefer issued snapshot GSTIN so later Branch GST changes never rewrite prints.
                'gstin' => filled($snapshotGstin) ? (string) $snapshotGstin : $company->gstin,
                'signature_url' => $company->signature_file_id !== null
                    ? route('branch.company.signature', absolute: false)
                    : null,
            ],
            'sampleBanner' => 'SAMPLE / NON-PRODUCTION — Not a legally operative tax invoice.',
        ]);
    }

    public function cancel(Request $request, BrokerInvoice $brokerInvoice, Company $company, Branch $branch): RedirectResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertInvoiceTenant($brokerInvoice, $company, $branch);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::BROKER_INVOICE_CANCEL);

        $validated = $request->validate([
            'cancellation_remark' => ['required', 'string', 'max:500'],
        ]);

        try {
            $this->invoices->cancel($brokerInvoice, $actor, $validated['cancellation_remark']);
        } catch (BrokerAuthorizationException|ValidationException $e) {
            throw $e;
        } catch (BrokerConflictException|BrokerDomainException $e) {
            throw ValidationException::withMessages(['cancellation_remark' => $e->getMessage()]);
        }

        return redirect()->route('branch.broker.invoices.show', [$brokerInvoice]);
    }

    public function storePayment(Request $request, BrokerInvoice $brokerInvoice, Company $company, Branch $branch): RedirectResponse|JsonResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertInvoiceTenant($brokerInvoice, $company, $branch);
        $this->assertPermission($actor, $company, $branch, PermissionCodes::BROKER_INVOICE_CREATE);

        $validated = $request->validate([
            'amount_received' => ['required', 'numeric', 'min:0'],
            'tds_amount' => ['nullable', 'numeric', 'min:0'],
            'deduction_amount' => ['nullable', 'numeric', 'min:0'],
            'deduction_reason' => ['nullable', 'string', 'max:255'],
            'payment_mode' => ['nullable', 'string', 'max:32'],
            'payment_date' => ['nullable', 'date'],
            'reference' => ['nullable', 'string', 'max:128'],
            'remark' => ['nullable', 'string', 'max:500'],
            'bank_cash_account_id' => ['nullable', 'uuid'],
        ]);

        $wantsJson = $request->wantsJson() && ! $request->header('X-Inertia');

        try {
            $payment = $this->invoices->recordPayment($brokerInvoice, $actor, $validated);
        } catch (BrokerAuthorizationException|ValidationException $e) {
            throw $e;
        } catch (BrokerConflictException|BrokerDomainException $e) {
            if ($wantsJson) {
                return response()->json([
                    'success' => false,
                    'message' => $e->getMessage(),
                ], 422);
            }

            throw ValidationException::withMessages(['amount_received' => $e->getMessage()]);
        }

        if ($wantsJson) {
            $fresh = $brokerInvoice->fresh(['payments']) ?? $brokerInvoice;

            return response()->json([
                'success' => true,
                'payment' => $payment->toArray(),
                'paid_amount' => $fresh->settledTotal(),
                'remaining_amount' => number_format((float) $fresh->balance_due, 2, '.', ''),
                'payment_status' => $fresh->payment_status->value,
            ]);
        }

        return redirect()->route('branch.broker.invoices.show', [$brokerInvoice]);
    }

    /**
     * @return array<string, mixed>
     */
    private function eligiblePayload(LorryReceipt $lr, bool $maySeeFreight): array
    {
        return [
            'id' => $lr->id,
            'lr_number' => $lr->lr_number,
            'lr_date' => $lr->lr_date?->format('d-m-Y'),
            'billing_customer_party_id' => $lr->billing_customer_party_id,
            'billing_customer_name' => $lr->billingCustomer?->name,
            'freight_total' => $this->freightPresentation->presentAmount($lr->freight_total, $maySeeFreight),
            'memo_number' => $lr->delivery?->memo_number,
            'pod_number' => $lr->delivery?->pod_number,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function detailPayload(BrokerInvoice $invoice, bool $maySeeFreight): array
    {
        $cgstAmount = (string) (data_get($invoice->gst_rate_snapshot, 'cgst_amount') ?? '0.00');
        $sgstAmount = (string) (data_get($invoice->gst_rate_snapshot, 'sgst_amount') ?? '0.00');
        $igstAmount = (string) (data_get($invoice->gst_rate_snapshot, 'igst_amount') ?? '0.00');

        $taxableFloat = (float) $invoice->taxable_total;
        $cgstRate = data_get($invoice->gst_rate_snapshot, 'cgst_rate');
        $sgstRate = data_get($invoice->gst_rate_snapshot, 'sgst_rate');
        $igstRate = data_get($invoice->gst_rate_snapshot, 'igst_rate');

        if ($taxableFloat > 0) {
            if ($cgstRate === null && (float) $cgstAmount > 0) {
                $cgstRate = number_format(((float) $cgstAmount / $taxableFloat) * 100, 4, '.', '');
            }
            if ($sgstRate === null && (float) $sgstAmount > 0) {
                $sgstRate = number_format(((float) $sgstAmount / $taxableFloat) * 100, 4, '.', '');
            }
            if ($igstRate === null && (float) $igstAmount > 0) {
                $igstRate = number_format(((float) $igstAmount / $taxableFloat) * 100, 4, '.', '');
            }
        }

        $deductionTotal = number_format(
            (float) $invoice->payments->whereNull('deleted_at')->sum(fn (BrokerInvoicePayment $p): float => (float) $p->deduction_amount),
            2,
            '.',
            '',
        );

        return [
            'id' => $invoice->id,
            'invoice_number' => $invoice->invoice_number,
            'manual_invoice_number' => $invoice->manual_invoice_number,
            'status' => $invoice->status->value,
            'payment_status' => $invoice->payment_status->value,
            'custom_invoice_type' => $invoice->custom_invoice_type,
            'custom_invoice_details' => $invoice->custom_invoice_details,
            'remark' => $invoice->remark,
            'invoice_date' => $invoice->invoice_date?->format('d-m-Y'),
            'invoice_date_iso' => $invoice->invoice_date?->toDateString(),
            'due_date' => $invoice->due_date?->format('d-m-Y'),
            'due_date_iso' => $invoice->due_date?->toDateString(),
            'effective_due_date' => $invoice->effectiveDueDate()?->format('d-m-Y'),
            'effective_due_date_iso' => $invoice->effectiveDueDate()?->toDateString(),
            'billing_customer_party_id' => $invoice->billing_customer_party_id,
            'billing_customer_name' => $invoice->billingCustomer?->name,
            'taxable_total' => $this->freightPresentation->presentAmount($invoice->taxable_total, $maySeeFreight),
            'gst_amount' => $this->freightPresentation->presentAmount($invoice->gst_amount, $maySeeFreight),
            'cgst_amount' => $this->freightPresentation->presentAmount($cgstAmount, $maySeeFreight),
            'sgst_amount' => $this->freightPresentation->presentAmount($sgstAmount, $maySeeFreight),
            'igst_amount' => $this->freightPresentation->presentAmount($igstAmount, $maySeeFreight),
            'cgst_rate' => $cgstRate,
            'sgst_rate' => $sgstRate,
            'igst_rate' => $igstRate,
            'supply_type' => data_get($invoice->gst_rate_snapshot, 'supply_type'),
            'tax_liability' => data_get($invoice->gst_rate_snapshot, 'tax_liability'),
            'invoice_total' => $this->freightPresentation->presentAmount($invoice->invoice_total, $maySeeFreight),
            'amount_received' => $this->freightPresentation->presentAmount($invoice->amount_received, $maySeeFreight),
            'customer_tds_amount' => $this->freightPresentation->presentAmount($invoice->customer_tds_amount, $maySeeFreight),
            'deduction_total' => $this->freightPresentation->presentAmount($deductionTotal, $maySeeFreight),
            'settled_total' => $this->freightPresentation->presentAmount($invoice->settledTotal(), $maySeeFreight),
            'balance_due' => $this->freightPresentation->presentAmount($invoice->balance_due, $maySeeFreight),
            'cancellation_remark' => $invoice->cancellation_remark,
            'lines' => $invoice->lines->map(fn ($line): array => [
                'id' => $line->id,
                'lorry_receipt_id' => $line->lorry_receipt_id,
                'lr_number' => $line->lorryReceipt->lr_number ?? $line->description,
                'memo_number' => $line->memo_number,
                'pod_number' => $line->pod_number,
                'freight_amount' => $this->freightPresentation->presentAmount($line->freight_amount, $maySeeFreight),
                'charges_amount' => $this->freightPresentation->presentAmount($line->charges_amount, $maySeeFreight),
                'shortage_damage_amount' => $this->freightPresentation->presentAmount($line->shortage_damage_amount, $maySeeFreight),
                'line_total' => $this->freightPresentation->presentAmount($line->line_total, $maySeeFreight),
            ])->values()->all(),
            'payments' => $invoice->payments->map(fn (BrokerInvoicePayment $payment): array => [
                'id' => $payment->id,
                'payment_date' => $payment->payment_date?->format('d-m-Y'),
                'payment_mode' => $payment->payment_mode,
                'amount_received' => $this->freightPresentation->presentAmount($payment->amount_received, $maySeeFreight),
                'tds_amount' => $this->freightPresentation->presentAmount($payment->tds_amount, $maySeeFreight),
                'deduction_amount' => $this->freightPresentation->presentAmount($payment->deduction_amount, $maySeeFreight),
                'deduction_reason' => $payment->deduction_reason,
                'reference_number' => $payment->reference_number,
                'remark' => $payment->remark,
            ])->values()->all(),
        ];
    }

    /**
     * @return array<string, bool>
     */
    private function invoicePermissions(
        User $actor,
        Company $company,
        Branch $branch,
        bool $maySeeFreight,
        ?BrokerInvoice $invoice = null,
    ): array {
        $unpaidActive = $invoice !== null
            && $invoice->status !== BrokerInvoiceStatus::Cancelled
            && $invoice->payment_status === BrokerInvoicePaymentStatus::Unpaid
            && ! $invoice->payments()->whereNull('deleted_at')->exists();

        return [
            'can_view' => $this->authorizer->allowsCustomer($actor, PermissionCodes::BROKER_INVOICE_VIEW, $company, $branch),
            'can_create' => $this->authorizer->allowsCustomer($actor, PermissionCodes::BROKER_INVOICE_CREATE, $company, $branch),
            'can_edit' => $unpaidActive
                && $this->authorizer->allowsCustomer($actor, PermissionCodes::BROKER_INVOICE_EDIT, $company, $branch),
            'can_delete' => $unpaidActive
                && $this->authorizer->allowsCustomer($actor, PermissionCodes::BROKER_INVOICE_CANCEL, $company, $branch),
            'can_cancel' => $unpaidActive
                && $this->authorizer->allowsCustomer($actor, PermissionCodes::BROKER_INVOICE_CANCEL, $company, $branch),
            'can_record_payment' => $invoice !== null
                && $invoice->status !== BrokerInvoiceStatus::Cancelled
                && $this->authorizer->allowsCustomer($actor, PermissionCodes::BROKER_INVOICE_CREATE, $company, $branch),
            'can_print' => $this->authorizer->allowsCustomer($actor, PermissionCodes::BROKER_INVOICE_PRINT, $company, $branch),
            'can_view_freight' => $maySeeFreight,
        ];
    }

    private function assertPermission(User $actor, Company $company, Branch $branch, string $code): void
    {
        if (! $this->authorizer->allowsCustomer($actor, $code, $company, $branch)) {
            abort(403, 'Not authorized for Broker invoice operation.');
        }
    }

    private function assertInvoiceTenant(BrokerInvoice $invoice, Company $company, Branch $branch): void
    {
        if ($invoice->company_id !== $company->id || $invoice->branch_id !== $branch->id) {
            abort(404);
        }
    }
}
