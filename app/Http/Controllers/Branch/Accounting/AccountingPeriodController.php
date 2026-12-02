<?php

namespace App\Http\Controllers\Branch\Accounting;

use App\Domains\Accounting\AccountingPeriodService;
use App\Domains\Accounting\Exceptions\AccountingDomainException;
use App\Domains\Company\CompanyAccessService;
use App\Domains\Rbac\PermissionAuthorizer;
use App\Domains\Rbac\PermissionCodes;
use App\Http\Controllers\Branch\Accounting\Concerns\AuthorizesAccountingPanel;
use App\Http\Controllers\Branch\Concerns\AuthorizesBranchPanel;
use App\Http\Controllers\Controller;
use App\Models\AccountingPeriod;
use App\Models\Branch;
use App\Models\Company;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class AccountingPeriodController extends Controller
{
    use AuthorizesAccountingPanel;
    use AuthorizesBranchPanel;

    public function __construct(
        private readonly CompanyAccessService $access,
        private readonly PermissionAuthorizer $authorizer,
        private readonly AccountingPeriodService $periods,
    ) {}

    public function index(Request $request, Company $company, Branch $branch): Response
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->authorizeAccounting($actor, $company, $branch, $this->authorizer, PermissionCodes::BRANCH_ACCOUNTING_VIEW);
        $abilities = $this->accountingAbilities($actor, $company, $branch, $this->authorizer);
        $canLock = $abilities['can_mutate'] && (
            (int) $actor->id === (int) $company->owner_user_id
            || $this->authorizer->allowsCustomer($actor, PermissionCodes::BRANCH_ACCOUNTING_APPROVE, $company, $branch)
        );

        $rows = [];
        foreach ($this->periods->listForCompany($company) as $period) {
            $rows[] = [
                'id' => $period->id,
                'label' => $period->label,
                'starts_on' => $period->starts_on->toDateString(),
                'ends_on' => $period->ends_on->toDateString(),
                'status' => $period->status->value,
                'closed_at' => $period->closed_at?->toIso8601String(),
                'urls' => [
                    'close' => route('branch.accounting.periods.close', $period, absolute: false),
                    'reopen' => route('branch.accounting.periods.reopen', $period, absolute: false),
                ],
            ];
        }

        return Inertia::render('accounting/periods/index', [
            'periods' => $rows,
            'permissions' => [
                'can_lock' => $canLock,
            ],
            'urls' => [
                'workspace' => route('branch.accounting.workspace', absolute: false),
            ],
        ]);
    }

    public function close(Request $request, AccountingPeriod $accountingPeriod, Company $company, Branch $branch): RedirectResponse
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

        if ($accountingPeriod->company_id !== $company->id) {
            abort(404);
        }

        $validated = $request->validate([
            'remark' => ['required', 'string', 'max:500'],
        ]);

        try {
            $this->periods->close($accountingPeriod, $actor, $validated['remark']);
        } catch (AccountingDomainException $e) {
            throw ValidationException::withMessages(['remark' => $e->getMessage()]);
        }

        return redirect()
            ->route('branch.accounting.periods.index')
            ->with('success', 'Financial Year closed.');
    }

    public function reopen(Request $request, AccountingPeriod $accountingPeriod, Company $company, Branch $branch): RedirectResponse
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

        if ($accountingPeriod->company_id !== $company->id) {
            abort(404);
        }

        $validated = $request->validate([
            'remark' => ['required', 'string', 'max:500'],
        ]);

        try {
            $this->periods->reopen($accountingPeriod, $actor, $validated['remark']);
        } catch (AccountingDomainException $e) {
            throw ValidationException::withMessages(['remark' => $e->getMessage()]);
        }

        return redirect()
            ->route('branch.accounting.periods.index')
            ->with('success', 'Financial Year reopened.');
    }
}
