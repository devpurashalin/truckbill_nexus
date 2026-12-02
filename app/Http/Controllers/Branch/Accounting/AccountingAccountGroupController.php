<?php

namespace App\Http\Controllers\Branch\Accounting;

use App\Domains\Accounting\AccountGroupService;
use App\Domains\Accounting\Enums\AccountNature;
use App\Domains\Accounting\Exceptions\AccountingDomainException;
use App\Domains\Company\CompanyAccessService;
use App\Domains\Rbac\PermissionAuthorizer;
use App\Domains\Rbac\PermissionCodes;
use App\Http\Controllers\Branch\Accounting\Concerns\AuthorizesAccountingPanel;
use App\Http\Controllers\Branch\Accounting\Concerns\BuildsAccountingReportExportUrls;
use App\Http\Controllers\Branch\Concerns\AuthorizesBranchPanel;
use App\Http\Controllers\Controller;
use App\Models\AccountGroup;
use App\Models\Branch;
use App\Models\Company;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class AccountingAccountGroupController extends Controller
{
    use AuthorizesAccountingPanel;
    use AuthorizesBranchPanel;
    use BuildsAccountingReportExportUrls;

    public function __construct(
        private readonly CompanyAccessService $access,
        private readonly PermissionAuthorizer $authorizer,
        private readonly AccountGroupService $groups,
    ) {}

    public function index(Request $request, Company $company, Branch $branch): Response
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->authorizeAccounting($actor, $company, $branch, $this->authorizer, PermissionCodes::BRANCH_ACCOUNTING_VIEW);
        $abilities = $this->accountingAbilities($actor, $company, $branch, $this->authorizer);
        $canManage = $abilities['can_mutate'] && (
            (int) $actor->id === (int) $company->owner_user_id
            || $this->authorizer->allowsCustomer($actor, PermissionCodes::BRANCH_ACCOUNTING_MASTER_MANAGE, $company, $branch)
        );

        $rows = $this->groups->listForCompany($company)->map(fn (AccountGroup $group): array => [
            'id' => $group->id,
            'name' => $group->name,
            'nature' => $group->nature->value,
            'nature_label' => $group->nature->label(),
            'parent_name' => $group->parent?->name,
            'is_system' => (bool) $group->is_system,
            'sort_order' => $group->sort_order,
            'child_count' => $group->children->count(),
        ])->values()->all();

        return Inertia::render('accounting/account-groups/index', [
            'groups' => $rows,
            'permissions' => [
                'can_create' => $canManage,
            ],
            'natureOptions' => collect(AccountNature::cases())->map(fn (AccountNature $nature): array => [
                'value' => $nature->value,
                'label' => $nature->label(),
            ])->values()->all(),
            'parentOptions' => collect($rows)->map(fn (array $row): array => [
                'value' => $row['id'],
                'label' => $row['name'],
            ])->values()->all(),
            'urls' => [
                'store' => route('branch.accounting.account-groups.store', absolute: false),
                'workspace' => route('branch.accounting.workspace', absolute: false),
                'ledgers' => route('branch.accounting.ledgers.index', absolute: false),
            ],
            'export_urls' => $abilities['can_tally_export']
                ? $this->accountingMasterExportUrls('account_groups')
                : null,
        ]);
    }

    public function store(Request $request, Company $company, Branch $branch): RedirectResponse
    {
        $actor = $this->activateBranchPanel($request, $company, $branch, $this->access);
        $this->authorizeAccounting(
            $actor,
            $company,
            $branch,
            $this->authorizer,
            PermissionCodes::BRANCH_ACCOUNTING_MASTER_MANAGE,
            requireMutation: true,
        );

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'nature' => ['required', Rule::enum(AccountNature::class)],
            'parent_id' => ['nullable', 'uuid'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:9999'],
        ]);

        try {
            $this->groups->create($company, $actor, $validated);
        } catch (AccountingDomainException $e) {
            throw ValidationException::withMessages(['name' => $e->getMessage()]);
        }

        return redirect()
            ->route('branch.accounting.account-groups.index')
            ->with('success', 'Account Group created.');
    }
}
