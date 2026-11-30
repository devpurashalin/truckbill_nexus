<?php

namespace App\Domains\Master\Party;

use App\Domains\Master\Party\Enums\DriverType;
use App\Domains\Subscription\Entitlement\CompanyCapabilities;
use App\Domains\Subscription\Entitlement\CompanyCapabilityResolver;
use App\Domains\Subscription\Enums\SubscriptionModule;
use App\Models\Company;
use Illuminate\Validation\ValidationException;

/**
 * Module rules for Driver Type: Broker drivers are always Temporary, OwnFleet may use either type.
 *
 * Permanent is withdrawn for a Broker-scoped operation and for a Broker-only company (Broker
 * without OwnFleet). Companies outside Broker (OwnFleet, Partload) keep both types.
 */
final class DriverTypePolicy
{
    /**
     * @return list<DriverType>
     */
    public function allowedTypes(Company $company, ?SubscriptionModule $module = null): array
    {
        return $this->permanentAllowed($company, $module)
            ? [DriverType::Permanent, DriverType::Temporary]
            : [DriverType::Temporary];
    }

    /**
     * Driver Type is a mandatory choice only when both types are available; otherwise it is implied.
     */
    public function isSelectable(Company $company, ?SubscriptionModule $module = null): bool
    {
        return count($this->allowedTypes($company, $module)) > 1;
    }

    /**
     * Pre-selected type on create forms: Permanent when OwnFleet can choose, otherwise the implied Temporary.
     */
    public function defaultType(Company $company, ?SubscriptionModule $module = null): DriverType
    {
        return $this->allowedTypes($company, $module)[0];
    }

    /**
     * Resolve the submitted type. A stored type may be kept unchanged so a lapsed OwnFleet
     * subscription never blocks edits to existing Permanent drivers.
     *
     * @throws ValidationException
     */
    public function resolve(
        Company $company,
        mixed $submitted,
        ?SubscriptionModule $module = null,
        ?DriverType $existing = null,
    ): DriverType {
        $allowed = $this->allowedTypes($company, $module);
        $value = strtolower(trim((string) $submitted));

        if ($value === '') {
            if ($existing !== null) {
                return $existing;
            }
            if (count($allowed) === 1) {
                return $allowed[0];
            }

            throw ValidationException::withMessages([
                'roles.attributes.driver_type' => 'Driver type is required.',
            ]);
        }

        $type = DriverType::tryFrom($value);
        if ($type === null) {
            throw ValidationException::withMessages([
                'roles.attributes.driver_type' => 'Driver type must be permanent or temporary.',
            ]);
        }

        if (! in_array($type, $allowed, true) && $type !== $existing) {
            throw ValidationException::withMessages([
                'roles.attributes.driver_type' => 'Permanent drivers are available only for OwnFleet. Broker drivers must be Temporary.',
            ]);
        }

        return $type;
    }

    private function permanentAllowed(Company $company, ?SubscriptionModule $module): bool
    {
        if ($module === SubscriptionModule::Broker) {
            return false;
        }

        $capabilities = app(CompanyCapabilityResolver::class);

        return $capabilities->allowsMutate($company, CompanyCapabilities::OWNFLEET_VEHICLE_DRIVERS)
            || ! $capabilities->allowsMutate($company, CompanyCapabilities::BROKER_LR);
    }
}
