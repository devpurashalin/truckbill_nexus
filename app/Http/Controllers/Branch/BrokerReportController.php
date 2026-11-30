<?php

namespace App\Http\Controllers\Branch;

use App\Domains\Broker\Enums\VoucherPaymentMode;
use App\Domains\Broker\Enums\VoucherStatus;
use App\Domains\Broker\Reports\BrokerOperationalReportService;
use App\Domains\Company\CompanyAccessService;
use App\Domains\Master\Party\Enums\PartyRoleType;
use App\Domains\Master\Party\PartyOptionQuery;
use App\Domains\Rbac\PermissionAuthorizer;
use App\Domains\Rbac\PermissionCodes;
use App\Http\Controllers\Branch\Concerns\AuthorizesBranchPanel;
use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Company;
use App\Models\User;
use App\Support\Presentation\FreightAmountPresentation;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class BrokerReportController extends Controller
{
    use AuthorizesBranchPanel;

    public function __construct(
        private readonly CompanyAccessService $access,
        private readonly PermissionAuthorizer $authorizer,
        private readonly BrokerOperationalReportService $reports,
        private readonly FreightAmountPresentation $freightPresentation,
        private readonly PartyOptionQuery $partyOptions,
    ) {}

    public function index(Request $request, Company $company, Branch $branch): Response
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertCanViewReports($actor, $company, $branch);

        $validated = $this->validatedFilters($request);
        $report = (string) ($validated['report'] ?? 'dispatch');
        $maySeeFreight = $this->freightPresentation->viewerMaySeeFreight($actor, $company, $branch);
        $dataset = $this->reports->build($company, $branch, $report, $validated, $maySeeFreight);

        $parties = $this->partyOptions->forRoles(
            $company,
            $branch,
            [
                PartyRoleType::Customer,
                PartyRoleType::TruckOwner,
                PartyRoleType::Transporter,
                PartyRoleType::Consignor,
                PartyRoleType::Consignee,
            ],
            limit: 300,
        );

        return Inertia::render('broker/reports/index', [
            'report' => $dataset,
            'filters' => [
                'report' => $dataset['report'],
                'from_date' => $validated['from_date'] ?? '',
                'to_date' => $validated['to_date'] ?? '',
                'party_id' => $validated['party_id'] ?? '',
                'payment_mode' => $validated['payment_mode'] ?? '',
                'status' => $validated['status'] ?? '',
                'search' => $validated['search'] ?? '',
            ],
            'options' => [
                'parties' => array_map(fn (array $party): array => [
                    'id' => $party['id'],
                    'name' => $party['name'],
                ], $parties),
                'paymentModes' => array_map(fn (VoucherPaymentMode $mode): array => [
                    'value' => $mode->value,
                    'label' => $mode->label(),
                ], VoucherPaymentMode::cases()),
                'voucherStatuses' => array_map(fn (VoucherStatus $status): array => [
                    'value' => $status->value,
                    'label' => $status->label(),
                ], VoucherStatus::cases()),
            ],
            'permissions' => [
                'can_view_freight' => $maySeeFreight,
            ],
            'urls' => [
                'index' => route('branch.broker.reports.index', absolute: false),
                'export' => route('branch.broker.reports.export', absolute: false),
            ],
        ]);
    }

    public function export(Request $request, Company $company, Branch $branch): StreamedResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->assertCanViewReports($actor, $company, $branch);

        $validated = $this->validatedFilters($request);
        $report = (string) ($validated['report'] ?? 'dispatch');
        $maySeeFreight = $this->freightPresentation->viewerMaySeeFreight($actor, $company, $branch);

        return $this->reports->streamCsv($company, $branch, $report, $validated, $maySeeFreight);
    }

    /**
     * @return array{
     *     report?: string|null,
     *     from_date?: string|null,
     *     to_date?: string|null,
     *     party_id?: string|null,
     *     payment_mode?: string|null,
     *     status?: string|null,
     *     search?: string|null
     * }
     */
    private function validatedFilters(Request $request): array
    {
        /** @var array{
         *     report?: string|null,
         *     from_date?: string|null,
         *     to_date?: string|null,
         *     party_id?: string|null,
         *     payment_mode?: string|null,
         *     status?: string|null,
         *     search?: string|null
         * }
         */
        return $request->validate([
            'report' => ['nullable', Rule::in(BrokerOperationalReportService::REPORTS)],
            'from_date' => ['nullable', 'date'],
            'to_date' => ['nullable', 'date'],
            'party_id' => ['nullable', 'uuid'],
            'payment_mode' => ['nullable', Rule::in(array_map(fn (VoucherPaymentMode $m): string => $m->value, VoucherPaymentMode::cases()))],
            'status' => ['nullable', Rule::in(array_map(fn (VoucherStatus $s): string => $s->value, VoucherStatus::cases()))],
            'search' => ['nullable', 'string', 'max:120'],
        ]);
    }

    private function assertCanViewReports(User $actor, Company $company, Branch $branch): void
    {
        foreach ([
            PermissionCodes::BROKER_LORRY_HIRE_VIEW,
            PermissionCodes::BROKER_VOUCHER_VIEW,
            PermissionCodes::BROKER_INVOICE_VIEW,
            PermissionCodes::LR_VIEW,
        ] as $permission) {
            if ($this->authorizer->allowsCustomer($actor, $permission, $company, $branch)) {
                return;
            }
        }

        abort(403, 'Not authorized to view Broker operational reports.');
    }
}
