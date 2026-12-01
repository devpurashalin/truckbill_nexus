<?php

declare(strict_types=1);

namespace App\Domains\CustomerInvoice\Ftl;

use App\Domains\Consignment\Enums\LrWorkflowContext;
use App\Domains\CustomerInvoice\Ftl\Exceptions\FtlInvoiceAuthorizationException;
use App\Domains\Rbac\PermissionAuthorizer;
use App\Domains\Rbac\PermissionCodes;
use App\Domains\Subscription\Entitlement\CompanyCapabilities;
use App\Domains\Subscription\Entitlement\CompanyCapabilityResolver;
use App\Models\Branch;
use App\Models\Company;
use App\Models\User;

/**
 * Per-workflow authority over unified FTL invoices: Broker Bilties need the Broker invoice
 * capability and permission, OwnFleet Bilties the OwnFleet invoice capability and permission.
 * Issued FTL invoices are viewed, printed, paid and cancelled on the Broker invoice screens, so
 * the unified screen is closed to actors who cannot view Broker invoices.
 */
final class FtlInvoiceAccess
{
    private const CREATE = [
        LrWorkflowContext::Broker->value => [CompanyCapabilities::BROKER_INVOICES, PermissionCodes::BROKER_INVOICE_CREATE],
        LrWorkflowContext::OwnFleet->value => [CompanyCapabilities::OWNFLEET_INVOICES, PermissionCodes::INVOICE_CREATE],
    ];

    private const EDIT = [
        LrWorkflowContext::Broker->value => [CompanyCapabilities::BROKER_INVOICES, PermissionCodes::BROKER_INVOICE_EDIT],
        LrWorkflowContext::OwnFleet->value => [CompanyCapabilities::OWNFLEET_INVOICES, PermissionCodes::INVOICE_EDIT],
    ];

    public function __construct(
        private readonly CompanyCapabilityResolver $capabilities,
        private readonly PermissionAuthorizer $authorizer = new PermissionAuthorizer,
    ) {}

    /**
     * Workflows whose Delivered Bilties the actor may put on a new invoice.
     *
     * @return list<LrWorkflowContext>
     */
    public function creatableContexts(User $actor, Company $company, Branch $branch): array
    {
        return $this->allowedContexts(self::CREATE, $actor, $company, $branch);
    }

    public function allowsCreate(User $actor, Company $company, Branch $branch, LrWorkflowContext $context): bool
    {
        return in_array($context, $this->creatableContexts($actor, $company, $branch), true);
    }

    /**
     * @return list<LrWorkflowContext>
     */
    public function editableContexts(User $actor, Company $company, Branch $branch): array
    {
        return $this->allowedContexts(self::EDIT, $actor, $company, $branch);
    }

    /**
     * @param  list<LrWorkflowContext>  $required
     * @param  list<LrWorkflowContext>  $allowed
     */
    public function assertCovers(array $required, array $allowed, string $operation): void
    {
        foreach ($required as $context) {
            if (! in_array($context, $allowed, true)) {
                throw new FtlInvoiceAuthorizationException(
                    'Not authorized to '.$operation.' invoices for '.($context === LrWorkflowContext::Broker ? 'Broker' : 'OwnFleet').' Bilties.',
                );
            }
        }
    }

    /**
     * @param  array<string, array{0: string, 1: string}>  $rules
     * @return list<LrWorkflowContext>
     */
    private function allowedContexts(array $rules, User $actor, Company $company, Branch $branch): array
    {
        if (! $this->capabilities->allowsRead($company, CompanyCapabilities::BROKER_INVOICES)
            || ! $this->authorizer->allowsCustomer($actor, PermissionCodes::BROKER_INVOICE_VIEW, $company, $branch)) {
            return [];
        }

        $allowed = [];
        foreach ($rules as $context => [$capability, $permission]) {
            if ($this->capabilities->allowsMutate($company, $capability)
                && $this->authorizer->allowsCustomer($actor, $permission, $company, $branch)) {
                $allowed[] = LrWorkflowContext::from($context);
            }
        }

        return $allowed;
    }
}
