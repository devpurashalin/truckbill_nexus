<?php

namespace App\Domains\Accounting;

use App\Domains\Accounting\Enums\CostCentreKind;
use App\Domains\Accounting\Exceptions\AccountingDomainException;
use App\Domains\Master\Vehicle\Enums\VehicleOwnership;
use App\Domains\OwnFleet\Enums\TripStatus;
use App\Domains\Subscription\Entitlement\CompanyCapabilities;
use App\Domains\Subscription\Entitlement\CompanyCapabilityResolver;
use App\Models\Branch;
use App\Models\Company;
use App\Models\CostCentre;
use App\Models\LorryReceipt;
use App\Models\Trip;
use App\Models\Vehicle;
use App\Support\Audit\AuditAction;
use App\Support\Audit\AuditedTransaction;
use App\Support\Audit\AuditWriter;
use App\Support\Tenant\TenantContext;
use App\Support\Tenant\TenantContextHolder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Str;

/**
 * Provisions Branch, Own Vehicle, and Trip cost centres from operational masters.
 * Trip centres are shared by every bilty on the same journey (one centre, not one per LR).
 */
final class CostCentreProvisioningService
{
    public function __construct(
        private readonly AuditedTransaction $audited = new AuditedTransaction,
        private readonly AuditWriter $audit = new AuditWriter,
        private readonly ?CompanyCapabilityResolver $capabilities = null,
    ) {}

    public function isAccountingEnabled(Company $company): bool
    {
        return ($this->capabilities ?? app(CompanyCapabilityResolver::class))
            ->allowsMutate($company, CompanyCapabilities::ACCOUNTING);
    }

    public function ensureForBranch(Company $company, Branch $branch): CostCentre
    {
        if ($branch->company_id !== $company->id) {
            throw new AccountingDomainException('Branch does not belong to this company.');
        }

        return $this->upsert($company, Branch::class, $branch->id, [
            'kind' => CostCentreKind::Branch,
            'name' => $this->label((string) $branch->name, 'Branch'),
            'parent_id' => null,
            'is_active' => $branch->deactivated_at === null && ! $branch->trashed(),
        ]);
    }

    public function ensureForVehicle(Company $company, Vehicle $vehicle): CostCentre
    {
        if ($vehicle->company_id !== $company->id) {
            throw new AccountingDomainException('Vehicle does not belong to this company.');
        }

        if ($vehicle->ownership !== VehicleOwnership::Own) {
            $existing = $this->findBySource($company, Vehicle::class, $vehicle->id);
            if ($existing === null) {
                throw new AccountingDomainException('Cost centres are provisioned only for own vehicles.');
            }

            return $this->upsert($company, Vehicle::class, $vehicle->id, [
                'kind' => CostCentreKind::Vehicle,
                'name' => $this->label((string) $vehicle->registration_number, 'Vehicle'),
                'parent_id' => $existing->parent_id,
                'is_active' => false,
            ]);
        }

        $parentId = null;
        if (filled($vehicle->branch_id)) {
            $branch = Branch::query()
                ->where('company_id', $company->id)
                ->whereKey($vehicle->branch_id)
                ->first();
            if ($branch !== null) {
                $parentId = $this->ensureForBranch($company, $branch)->id;
            }
        }

        $active = (bool) $vehicle->is_active && ! $vehicle->trashed();

        return $this->upsert($company, Vehicle::class, $vehicle->id, [
            'kind' => CostCentreKind::Vehicle,
            'name' => $this->label((string) $vehicle->registration_number, 'Vehicle'),
            'parent_id' => $parentId,
            'is_active' => $active,
        ]);
    }

    public function ensureForTrip(Company $company, Trip|LorryReceipt $source): CostCentre
    {
        $trip = $source instanceof Trip ? $source : $this->tripForReceipt($company, $source);
        $receipt = $source instanceof LorryReceipt ? $source : $this->primaryReceipt($company, $source);

        if ($trip !== null) {
            if ($trip->company_id !== $company->id) {
                throw new AccountingDomainException('Trip does not belong to this company.');
            }

            return $this->ensureTripCentre($company, $trip, $receipt);
        }

        if ($receipt === null || $receipt->company_id !== $company->id) {
            throw new AccountingDomainException('Lorry Receipt does not belong to this company.');
        }

        return $this->upsert($company, LorryReceipt::class, $receipt->id, [
            'kind' => CostCentreKind::Trip,
            'name' => $this->label('Bilty '.$receipt->lr_number, 'Bilty'),
            'parent_id' => $this->journeyParentId($company, null, $receipt),
            'is_active' => $receipt->cancelled_at === null && ! $receipt->trashed(),
        ]);
    }

    /**
     * Centres for active branches and own vehicles. Trip centres are created on trip create or first posting.
     */
    public function seedForCompany(Company $company): void
    {
        Branch::query()
            ->where('company_id', $company->id)
            ->whereNull('deactivated_at')
            ->whereNull('deleted_at')
            ->orderBy('name')
            ->each(function (Branch $branch) use ($company): void {
                $this->ensureForBranch($company, $branch);
            });

        Vehicle::query()
            ->where('company_id', $company->id)
            ->where('ownership', VehicleOwnership::Own->value)
            ->where('is_active', true)
            ->whereNull('deleted_at')
            ->orderBy('registration_number')
            ->each(function (Vehicle $vehicle) use ($company): void {
                $this->ensureForVehicle($company, $vehicle);
            });
    }

    public function seedIfEnabled(Company $company): void
    {
        if (! $this->isAccountingEnabled($company)) {
            return;
        }

        $this->seedForCompany($company);
    }

    public function syncBranchIfEnabled(Company $company, Branch $branch): void
    {
        if (! $this->isAccountingEnabled($company)) {
            return;
        }

        $this->ensureForBranch($company, $branch);
    }

    public function syncVehicleIfEnabled(Company $company, Vehicle $vehicle): void
    {
        if (! $this->isAccountingEnabled($company)) {
            return;
        }

        if ($vehicle->ownership !== VehicleOwnership::Own) {
            $this->deactivateLinkedCentre($company, Vehicle::class, $vehicle->id);

            return;
        }

        $this->ensureForVehicle($company, $vehicle);
    }

    public function syncTripIfEnabled(Company $company, Trip $trip): void
    {
        if (! $this->isAccountingEnabled($company)) {
            return;
        }

        if ($trip->status === TripStatus::Cancelled || $trip->trashed()) {
            $this->deactivateJourney($company, $trip);

            return;
        }

        $this->ensureForTrip($company, $trip);
    }

    public function deactivateLinkedCentre(Company $company, string $sourceType, string $sourceId): void
    {
        $existing = $this->findBySource($company, $sourceType, $sourceId);
        if ($existing === null || $existing->is_active === false) {
            return;
        }

        $this->upsert($company, $sourceType, $sourceId, [
            'kind' => $existing->kind,
            'name' => $existing->name,
            'parent_id' => $existing->parent_id,
            'is_active' => false,
        ]);
    }

    public function deactivateJourney(Company $company, Trip $trip): void
    {
        $this->deactivateLinkedCentre($company, Trip::class, $trip->id);

        $receiptIds = LorryReceipt::query()
            ->where('company_id', $company->id)
            ->where(function ($query) use ($trip): void {
                $query->where('trip_id', $trip->id)
                    ->orWhere('id', $trip->lorry_receipt_id);
            })
            ->pluck('id');

        foreach ($receiptIds as $receiptId) {
            $this->deactivateLinkedCentre($company, LorryReceipt::class, (string) $receiptId);
        }
    }

    private function ensureTripCentre(Company $company, Trip $trip, ?LorryReceipt $receipt): CostCentre
    {
        $receiptIds = $this->receiptIdsForTrip($company, $trip, $receipt);
        $existing = $this->findBySource($company, Trip::class, $trip->id);

        if ($existing === null) {
            $existing = CostCentre::query()
                ->where('company_id', $company->id)
                ->where('source_type', LorryReceipt::class)
                ->whereIn('source_id', $receiptIds)
                ->whereNull('deleted_at')
                ->orderBy('created_at')
                ->first();
        }

        $active = $trip->status !== TripStatus::Cancelled && ! $trip->trashed();
        $centre = $this->upsert($company, Trip::class, $trip->id, [
            'kind' => CostCentreKind::Trip,
            'name' => $this->tripLabel($trip, $receipt),
            'parent_id' => $this->journeyParentId($company, $trip, $receipt),
            'is_active' => $active,
        ], $existing);

        CostCentre::query()
            ->where('company_id', $company->id)
            ->where('source_type', LorryReceipt::class)
            ->whereIn('source_id', $receiptIds)
            ->where('id', '!=', $centre->id)
            ->whereNull('deleted_at')
            ->where('is_active', true)
            ->each(function (CostCentre $stray) use ($company): void {
                $this->deactivateLinkedCentre($company, (string) $stray->source_type, (string) $stray->source_id);
            });

        return $centre;
    }

    /**
     * @param  array{kind: CostCentreKind, name: string, parent_id: string|null, is_active: bool}  $attributes
     */
    private function upsert(
        Company $company,
        string $sourceType,
        string $sourceId,
        array $attributes,
        ?CostCentre $existing = null,
    ): CostCentre {
        return $this->audited->run(function () use ($company, $sourceType, $sourceId, $attributes, $existing): CostCentre {
            $previous = TenantContextHolder::get();
            TenantContextHolder::inject(new TenantContext(
                companyId: $company->id,
                branchId: null,
                ownerId: (string) $company->owner_user_id,
                isInternal: false,
                isOwnerScope: true,
            ));

            try {
                $centre = $existing ?? $this->findBySource($company, $sourceType, $sourceId);
                $name = $this->uniqueName($company, $attributes['name'], $centre?->id);

                if ($centre === null) {
                    try {
                        $centre = CostCentre::query()->create([
                            'id' => (string) Str::uuid(),
                            'company_id' => $company->id,
                            'parent_id' => $attributes['parent_id'],
                            'name' => $name,
                            'code' => null,
                            'kind' => $attributes['kind'],
                            'source_type' => $sourceType,
                            'source_id' => $sourceId,
                            'is_active' => $attributes['is_active'],
                        ]);
                    } catch (UniqueConstraintViolationException) {
                        $centre = $this->findBySource($company, $sourceType, $sourceId);
                        if ($centre === null) {
                            throw new AccountingDomainException('Cost Centre could not be provisioned.');
                        }
                    }

                    if ($centre->wasRecentlyCreated) {
                        $this->audit->write(
                            AuditAction::Created,
                            CostCentre::class,
                            $centre->id,
                            remark: null,
                            before: null,
                            after: $centre->toArray(),
                        );
                    }
                }

                $centre->fill([
                    'parent_id' => $attributes['parent_id'],
                    'name' => $this->uniqueName($company, $attributes['name'], $centre->id),
                    'kind' => $attributes['kind'],
                    'source_type' => $sourceType,
                    'source_id' => $sourceId,
                    'is_active' => $attributes['is_active'],
                ]);

                if ($centre->isDirty()) {
                    $before = $centre->getOriginal();
                    $centre->save();
                    $this->audit->write(
                        AuditAction::Updated,
                        CostCentre::class,
                        $centre->id,
                        remark: 'Sync automatic Cost Centre',
                        before: $before,
                        after: $centre->toArray(),
                    );
                }

                return $centre->refresh();
            } finally {
                if ($previous === null) {
                    TenantContextHolder::clear();
                } else {
                    TenantContextHolder::inject($previous);
                }
            }
        });
    }

    private function findBySource(Company $company, string $sourceType, string $sourceId): ?CostCentre
    {
        return CostCentre::query()
            ->where('company_id', $company->id)
            ->where('source_type', $sourceType)
            ->where('source_id', $sourceId)
            ->whereNull('deleted_at')
            ->first();
    }

    private function tripForReceipt(Company $company, LorryReceipt $receipt): ?Trip
    {
        if ($receipt->trip_id === null) {
            return null;
        }

        return Trip::query()
            ->where('company_id', $company->id)
            ->whereKey($receipt->trip_id)
            ->first();
    }

    private function primaryReceipt(Company $company, Trip $trip): ?LorryReceipt
    {
        return LorryReceipt::query()
            ->where('company_id', $company->id)
            ->whereKey($trip->lorry_receipt_id)
            ->first();
    }

    /**
     * @return list<string>
     */
    private function receiptIdsForTrip(Company $company, Trip $trip, ?LorryReceipt $receipt): array
    {
        $ids = LorryReceipt::query()
            ->where('company_id', $company->id)
            ->where('trip_id', $trip->id)
            ->pluck('id')
            ->all();

        $ids[] = $trip->lorry_receipt_id;
        if ($receipt !== null) {
            $ids[] = $receipt->id;
        }

        return array_values(array_unique(array_filter(array_map(
            static fn (mixed $id): string => (string) $id,
            $ids,
        ))));
    }

    private function tripLabel(Trip $trip, ?LorryReceipt $receipt): string
    {
        $number = $receipt?->lr_number;
        if (! filled($number)) {
            $number = LorryReceipt::query()->whereKey($trip->lorry_receipt_id)->value('lr_number');
        }

        return $this->label(filled($number) ? 'Trip '.$number : 'Trip', 'Trip');
    }

    private function journeyParentId(Company $company, ?Trip $trip, ?LorryReceipt $receipt): ?string
    {
        $vehicleId = ($trip !== null ? $trip->vehicle_id : null) ?? ($receipt !== null ? $receipt->vehicle_id : null);
        if (filled($vehicleId)) {
            $vehicle = Vehicle::query()
                ->where('company_id', $company->id)
                ->whereKey($vehicleId)
                ->first();
            if ($vehicle !== null && $vehicle->ownership === VehicleOwnership::Own) {
                return $this->ensureForVehicle($company, $vehicle)->id;
            }
        }

        $branchId = ($trip !== null ? $trip->branch_id : null) ?? ($receipt !== null ? $receipt->branch_id : null);
        if (! filled($branchId)) {
            return null;
        }

        $branch = Branch::query()
            ->where('company_id', $company->id)
            ->whereKey($branchId)
            ->first();

        return $branch === null ? null : $this->ensureForBranch($company, $branch)->id;
    }

    private function label(string $name, string $fallback): string
    {
        $trimmed = trim($name);

        return $trimmed !== '' ? $trimmed : $fallback;
    }

    private function uniqueName(Company $company, string $desired, ?string $exceptId): string
    {
        $name = mb_substr($this->label($desired, 'Cost Centre'), 0, 191);
        $taken = CostCentre::query()
            ->where('company_id', $company->id)
            ->whereNull('deleted_at')
            ->when($exceptId !== null, fn ($query) => $query->where('id', '!=', $exceptId))
            ->whereRaw('lower(name) = ?', [mb_strtolower($name)])
            ->exists();

        if (! $taken) {
            return $name;
        }

        $suffix = ' · '.Str::upper(Str::substr((string) ($exceptId ?? Str::uuid()), 0, 8));

        return mb_substr($name, 0, 191 - mb_strlen($suffix)).$suffix;
    }
}
