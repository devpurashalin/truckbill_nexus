<?php

namespace App\Http\Controllers\Branch\Accounting;

use App\Domains\Company\CompanyAccessService;
use App\Domains\Rbac\PermissionAuthorizer;
use App\Domains\Rbac\PermissionCodes;
use App\Domains\Tds\TdsPeriodService;
use App\Http\Controllers\Branch\Accounting\Concerns\AuthorizesAccountingPanel;
use App\Http\Controllers\Branch\Concerns\AuthorizesBranchPanel;
use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Company;
use App\Models\CompanyTdsPeriod;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class TdsPeriodController extends Controller
{
    use AuthorizesAccountingPanel;
    use AuthorizesBranchPanel;

    public function __construct(
        private readonly CompanyAccessService $access,
        private readonly PermissionAuthorizer $authorizer,
        private readonly TdsPeriodService $periods,
    ) {}

    public function index(Request $request, Company $company, Branch $branch): Response
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->authorizeAccounting($actor, $company, $branch, $this->authorizer, PermissionCodes::BRANCH_ACCOUNTING_VIEW);
        $abilities = $this->accountingAbilities($actor, $company, $branch, $this->authorizer);
        $canManage = $abilities['can_mutate'] && (
            (int) $actor->id === (int) $company->owner_user_id
            || $this->authorizer->allowsCustomer($actor, PermissionCodes::BRANCH_ACCOUNTING_APPROVE, $company, $branch)
        );

        $this->periods->ensurePeriod($company, CarbonImmutable::now('Asia/Kolkata'), $actor);

        $financialYear = $request->string('financial_year')->toString() ?: null;
        $rows = $this->periods->listForCompany($company, $financialYear)
            ->map(function (CompanyTdsPeriod $period): array {
                $refreshed = $this->periods->refreshTotals($period);

                return [
                    'id' => $refreshed->id,
                    'financial_year' => $refreshed->financial_year,
                    'period_label' => sprintf('%02d/%d', $refreshed->period_month, $refreshed->period_year),
                    'period_month' => $refreshed->period_month,
                    'period_year' => $refreshed->period_year,
                    'status' => $refreshed->status->value,
                    'locks_on' => $refreshed->locks_on?->toDateString(),
                    'total_deducted' => (string) $refreshed->total_deducted,
                    'total_adjustments' => (string) $refreshed->total_adjustments,
                    'tds_payable' => (string) $refreshed->tds_payable,
                    'tds_submitted' => (string) $refreshed->tds_submitted,
                    'pending_liability' => (string) $refreshed->pending_liability,
                    'submission_date' => $refreshed->submission_date?->toDateString(),
                    'challan_reference' => $refreshed->challan_reference,
                    'urls' => [
                        'lock' => route('branch.accounting.tds-periods.lock', $refreshed, absolute: false),
                        'submit' => route('branch.accounting.tds-periods.submit', $refreshed, absolute: false),
                        'reopen' => route('branch.accounting.tds-periods.reopen', $refreshed, absolute: false),
                    ],
                ];
            })
            ->values()
            ->all();

        $fyOptions = collect($rows)
            ->pluck('financial_year')
            ->unique()
            ->sortDesc()
            ->values()
            ->all();

        return Inertia::render('accounting/tds-periods/index', [
            'periods' => $rows,
            'filters' => [
                'financial_year' => $financialYear,
            ],
            'financialYearOptions' => $fyOptions,
            'submissionDay' => $this->periods->submissionDay($company),
            'permissions' => [
                'can_manage' => $canManage,
            ],
            'urls' => [
                'index' => route('branch.accounting.tds-periods.index', absolute: false),
                'workspace' => route('branch.accounting.workspace', absolute: false),
            ],
        ]);
    }

    public function lock(Request $request, CompanyTdsPeriod $companyTdsPeriod, Company $company, Branch $branch): RedirectResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->authorizeAccounting(
            $actor,
            $company,
            $branch,
            $this->authorizer,
            PermissionCodes::BRANCH_ACCOUNTING_APPROVE,
            requireMutation: true,
        );
        $this->assertCompanyPeriod($companyTdsPeriod, $company);

        $validated = $request->validate([
            'remark' => ['nullable', 'string', 'max:500'],
        ]);

        $this->periods->lock($companyTdsPeriod, $actor, $validated);

        return redirect()
            ->route('branch.accounting.tds-periods.index')
            ->with('success', 'TDS period locked.');
    }

    public function submit(Request $request, CompanyTdsPeriod $companyTdsPeriod, Company $company, Branch $branch): RedirectResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->authorizeAccounting(
            $actor,
            $company,
            $branch,
            $this->authorizer,
            PermissionCodes::BRANCH_ACCOUNTING_APPROVE,
            requireMutation: true,
        );
        $this->assertCompanyPeriod($companyTdsPeriod, $company);

        $validated = $request->validate([
            'tds_submitted' => ['required', 'numeric', 'min:0'],
            'challan_reference' => ['nullable', 'string', 'max:191'],
            'submission_date' => ['nullable', 'date'],
            'remark' => ['nullable', 'string', 'max:500'],
        ]);

        $this->periods->submit($companyTdsPeriod, $actor, $validated);

        return redirect()
            ->route('branch.accounting.tds-periods.index')
            ->with('success', 'TDS period submitted.');
    }

    public function reopen(Request $request, CompanyTdsPeriod $companyTdsPeriod, Company $company, Branch $branch): RedirectResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->authorizeAccounting(
            $actor,
            $company,
            $branch,
            $this->authorizer,
            PermissionCodes::BRANCH_ACCOUNTING_APPROVE,
            requireMutation: true,
        );
        $this->assertCompanyPeriod($companyTdsPeriod, $company);

        $validated = $request->validate([
            'remark' => ['required', 'string', 'max:500'],
        ]);

        $this->periods->reopen($companyTdsPeriod, $actor, $validated);

        return redirect()
            ->route('branch.accounting.tds-periods.index')
            ->with('success', 'TDS period reopened.');
    }

    private function assertCompanyPeriod(CompanyTdsPeriod $period, Company $company): void
    {
        if ($period->company_id !== $company->id) {
            abort(404);
        }
    }
}
