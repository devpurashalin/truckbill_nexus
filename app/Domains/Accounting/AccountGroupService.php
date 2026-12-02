<?php

namespace App\Domains\Accounting;

use App\Domains\Accounting\Enums\AccountNature;
use App\Domains\Accounting\Exceptions\AccountingDomainException;
use App\Domains\Subscription\Entitlement\CompanyCapabilities;
use App\Domains\Subscription\Entitlement\CompanyCapabilityResolver;
use App\Models\AccountGroup;
use App\Models\Company;
use App\Models\User;
use App\Support\Audit\AuditAction;
use App\Support\Audit\AuditedTransaction;
use App\Support\Audit\AuditWriter;
use App\Support\Tenant\TenantContext;
use App\Support\Tenant\TenantContextHolder;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

final class AccountGroupService
{
    public function __construct(
        private readonly ChartOfAccountsBootstrapService $coa = new ChartOfAccountsBootstrapService,
        private readonly AuditedTransaction $audited = new AuditedTransaction,
        private readonly AuditWriter $audit = new AuditWriter,
    ) {}

    /**
     * @return Collection<int, AccountGroup>
     */
    public function listForCompany(Company $company): Collection
    {
        $this->coa->ensureDefaults($company);

        return AccountGroup::query()
            ->where('company_id', $company->id)
            ->whereNull('deleted_at')
            ->with(['parent', 'children'])
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();
    }

    /**
     * @param  array{name: string, nature: string, parent_id?: string|null, sort_order?: int|null}  $payload
     */
    public function create(Company $company, User $actor, array $payload): AccountGroup
    {
        if (! app(CompanyCapabilityResolver::class)->allowsMutate($company, CompanyCapabilities::ACCOUNTING)) {
            throw new AccountingDomainException('Accounting add-on entitlement is required to manage Account Groups.');
        }

        $this->coa->ensureDefaults($company);

        $name = trim($payload['name']);
        if ($name === '') {
            throw ValidationException::withMessages(['name' => 'Enter the Account Group name.']);
        }

        $nature = AccountNature::tryFrom((string) $payload['nature'])
            ?? throw ValidationException::withMessages(['nature' => 'Select a valid account nature.']);

        $parentId = filled($payload['parent_id'] ?? null) ? (string) $payload['parent_id'] : null;
        if ($parentId !== null) {
            $parent = AccountGroup::query()
                ->where('company_id', $company->id)
                ->whereKey($parentId)
                ->whereNull('deleted_at')
                ->first();
            if ($parent === null) {
                throw ValidationException::withMessages(['parent_id' => 'Parent Account Group was not found.']);
            }
            if ($parent->nature !== $nature) {
                throw ValidationException::withMessages(['nature' => 'Child groups must share the parent nature.']);
            }
        }

        $duplicate = AccountGroup::query()
            ->where('company_id', $company->id)
            ->whereNull('deleted_at')
            ->whereRaw('lower(name) = ?', [mb_strtolower($name)])
            ->exists();
        if ($duplicate) {
            throw ValidationException::withMessages(['name' => 'An Account Group with this name already exists.']);
        }

        return $this->audited->run(function () use ($company, $name, $nature, $parentId, $payload): AccountGroup {
            $previous = TenantContextHolder::get();
            TenantContextHolder::inject(new TenantContext(
                companyId: $company->id,
                branchId: null,
                ownerId: (string) $company->owner_user_id,
                isInternal: false,
                isOwnerScope: true,
            ));

            try {
                $group = AccountGroup::query()->create([
                    'id' => (string) Str::uuid(),
                    'company_id' => $company->id,
                    'parent_id' => $parentId,
                    'name' => $name,
                    'nature' => $nature,
                    'sort_order' => (int) ($payload['sort_order'] ?? 500),
                    'is_system' => false,
                ]);

                $this->audit->write(
                    AuditAction::Created,
                    AccountGroup::class,
                    $group->id,
                    remark: 'Create Account Group '.$group->name,
                    before: null,
                    after: $group->toArray(),
                );

                return $group;
            } finally {
                if ($previous === null) {
                    TenantContextHolder::clear();
                } else {
                    TenantContextHolder::inject($previous);
                }
            }
        });
    }

    public function assertCanDelete(AccountGroup $group): void
    {
        if ($group->is_system) {
            throw new AccountingDomainException('System Account Groups cannot be deleted.');
        }

        if ($group->children()->whereNull('deleted_at')->exists()) {
            throw new AccountingDomainException('Remove nested Account Groups before deleting this group.');
        }

        if ($group->ledgers()->whereNull('deleted_at')->exists()) {
            throw new AccountingDomainException('Move or deactivate ledgers before deleting this Account Group.');
        }
    }
}
