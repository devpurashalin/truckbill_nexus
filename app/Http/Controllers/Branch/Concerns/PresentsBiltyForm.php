<?php

namespace App\Http\Controllers\Branch\Concerns;

use App\Domains\Company\CompanyAccessService;
use App\Domains\Consignment\Support\FreightRateTypeCatalog;
use App\Domains\Master\Catalogue\Enums\OwnerCatalogueType;
use App\Domains\Master\Party\Enums\PartyRoleType;
use App\Domains\Master\Party\PartyOptionQuery;
use App\Domains\Master\Vehicle\Enums\VehicleOwnership;
use App\Domains\Master\Vehicle\VehicleOptionQuery;
use App\Domains\Rbac\PermissionAuthorizer;
use App\Domains\Subscription\Entitlement\CompanyCapabilities;
use App\Domains\Subscription\Entitlement\CompanyCapabilityResolver;
use App\Models\BankCashAccount;
use App\Models\Branch;
use App\Models\Company;
use App\Models\OwnerCatalogueItem;
use App\Models\OwnerTyreLayout;
use App\Models\Station;
use App\Models\User;

/**
 * Master options and quick-create URLs shared by the single Bilty form and the Linked Bilty form.
 */
trait PresentsBiltyForm
{
    /**
     * @param  list<VehicleOwnership>|null  $vehicleOwnerships  null omits vehicles (Partload form)
     * @return array<string, mixed>
     */
    protected function biltyFormOptions(Company $company, Branch $branch, ?array $vehicleOwnerships): array
    {
        $partyOptions = app(PartyOptionQuery::class);
        $capabilities = app(CompanyCapabilityResolver::class);

        $stations = Station::query()
            ->where('owner_user_id', $company->owner_user_id)
            ->where('is_active', true)
            ->whereNull('deleted_at')
            ->orderBy('name')
            ->limit(300)
            ->get(['id', 'name', 'city', 'state']);

        $vehicles = $vehicleOwnerships === null ? [] : app(VehicleOptionQuery::class)->forBranch(
            company: $company,
            branch: $branch,
            limit: 200,
            ownerships: $vehicleOwnerships !== [] ? $vehicleOwnerships : null,
            withTripEligibility: in_array(VehicleOwnership::Own, $vehicleOwnerships, true),
        );

        return [
            'rateTypeOptions' => FreightRateTypeCatalog::inertiaOptions(),
            'consignors' => $partyOptions->forRoles($company, $branch, PartyRoleType::Consignor, 300),
            'consignees' => $partyOptions->forRoles($company, $branch, PartyRoleType::Consignee, 300),
            'billingCustomers' => $partyOptions->forRoles($company, $branch, PartyRoleType::Customer, 300),
            'stations' => $stations->map(fn (Station $station): array => [
                'id' => $station->id,
                'name' => $station->name,
                'city' => $station->city,
                'state' => $station->state,
            ])->values()->all(),
            'goodsTypes' => $this->catalogueOptions($company, OwnerCatalogueType::GoodsType),
            'packageTypes' => $this->catalogueOptions($company, OwnerCatalogueType::PackageType),
            'vehicles' => $vehicles,
            'drivers' => $capabilities->allowsRead($company, CompanyCapabilities::MASTERS_PARTIES_DRIVER_ROLE)
                ? $partyOptions->forRoles($company, $branch, PartyRoleType::Driver, 300)
                : [],
            'bankCashAccounts' => $capabilities->allowsRead($company, CompanyCapabilities::OWNFLEET_TRIPS)
                ? BankCashAccount::query()
                    ->where('company_id', $company->id)
                    ->where(function ($query) use ($branch): void {
                        $query->whereNull('branch_id')->orWhere('branch_id', $branch->id);
                    })
                    ->where('is_active', true)
                    ->whereNull('deleted_at')
                    ->orderBy('name')
                    ->get(['id', 'name', 'account_kind'])
                    ->map(fn (BankCashAccount $acc): array => [
                        'id' => (string) $acc->id,
                        'name' => (string) $acc->name,
                        'account_type' => (string) $acc->account_kind,
                    ])->values()->all()
                : [],
            'vehicleQuickCreate' => $this->vehicleQuickCreateOptions($company, $branch),
        ];
    }

    /**
     * Master option and quick-create endpoints the Bilty forms call.
     *
     * @return array<string, string|null>
     */
    protected function biltyMasterUrls(User $actor, Company $company, Branch $branch, CompanyAccessService $access, PermissionAuthorizer $authorizer): array
    {
        $capabilities = app(CompanyCapabilityResolver::class);
        $canCreateMaster = $this->masterPermissions($actor, $company, $branch, $access, $authorizer)['can_create'];
        $canCreateParty = $canCreateMaster && $capabilities->allowsMutate($company, CompanyCapabilities::MASTERS_PARTIES);
        $canCreateVehicle = $canCreateMaster && $capabilities->allowsMutate($company, CompanyCapabilities::MASTERS_VEHICLES);

        return [
            'parties_options' => route('branch.parties.options', absolute: false),
            'parties_tds_for_payee' => route('branch.parties.tds-for-payee', absolute: false),
            'parties_create' => $canCreateParty ? route('branch.parties.create', absolute: false) : null,
            'parties_store' => $canCreateParty ? route('branch.parties.store', absolute: false) : null,
            'vehicles_options' => route('branch.vehicles.options', absolute: false),
            'vehicles_create' => $canCreateVehicle ? route('branch.vehicles.create', absolute: false) : null,
            'vehicles_store' => $canCreateVehicle ? route('branch.vehicles.store', absolute: false) : null,
            'goods_types_store' => $canCreateMaster && $capabilities->allowsMutate($company, CompanyCapabilities::MASTERS_GOODS_TYPES)
                ? route('branch.goods-types.store', absolute: false)
                : null,
            'package_types_store' => $canCreateMaster && $capabilities->allowsMutate($company, CompanyCapabilities::MASTERS_PACKAGE_TYPES)
                ? route('branch.package-types.store', absolute: false)
                : null,
            'stations_store' => $canCreateMaster && $capabilities->allowsMutate($company, CompanyCapabilities::MASTERS_STATIONS)
                ? route('branch.stations.store', absolute: false)
                : null,
        ];
    }

    /**
     * @return list<array{id: string, name: string}>
     */
    private function catalogueOptions(Company $company, OwnerCatalogueType $type): array
    {
        return array_values(OwnerCatalogueItem::query()
            ->where('owner_user_id', $company->owner_user_id)
            ->where('catalogue_type', $type->value)
            ->where('is_active', true)
            ->whereNull('deleted_at')
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (OwnerCatalogueItem $item): array => ['id' => (string) $item->id, 'name' => (string) $item->name])
            ->all());
    }

    /**
     * Catalogue / driver / ownership options for inline Vehicle quick create on Bilty.
     *
     * @return array{
     *     ownershipOptions: list<array{value: string, label: string}>,
     *     truckTypesAvailable: bool,
     *     truckTypes: list<array{id: string, name: string}>,
     *     tyreLayouts: list<array{id: string, name: string}>,
     *     drivers: list<array{id: string, name: string}>,
     *     truckTypesStoreUrl: ?string,
     *     tyreLayoutsStoreUrl: ?string
     * }
     */
    private function vehicleQuickCreateOptions(Company $company, Branch $branch): array
    {
        $capabilities = app(CompanyCapabilityResolver::class);
        $allowedOwnerships = $capabilities->allowedVehicleOwnerships($company);
        $allowsOwn = in_array(VehicleOwnership::Own, $allowedOwnerships, true);
        $truckTypesAvailable = $capabilities->allowsRead($company, CompanyCapabilities::OWNFLEET_TRUCK_TYPES);

        $tyreLayouts = $allowsOwn
            ? OwnerTyreLayout::query()
                ->where('owner_user_id', $company->owner_user_id)
                ->where('is_active', true)
                ->whereNull('deleted_at')
                ->orderBy('name')
                ->limit(200)
                ->get(['id', 'name'])
            : collect();

        $drivers = $capabilities->allowsRead($company, CompanyCapabilities::MASTERS_PARTIES_DRIVER_ROLE)
            ? app(PartyOptionQuery::class)->forRoles($company, $branch, PartyRoleType::Driver, 100)
            : [];

        return [
            'ownershipOptions' => array_values(collect($allowedOwnerships)->map(fn (VehicleOwnership $ownership): array => [
                'value' => $ownership->value,
                'label' => $ownership->label(),
            ])->all()),
            'truckTypesAvailable' => $truckTypesAvailable,
            'truckTypes' => $truckTypesAvailable ? $this->catalogueOptions($company, OwnerCatalogueType::TruckType) : [],
            'tyreLayouts' => array_values($tyreLayouts->map(fn (OwnerTyreLayout $item): array => [
                'id' => (string) $item->id,
                'name' => (string) $item->name,
            ])->all()),
            'drivers' => array_values(collect($drivers)->map(fn (array $driver): array => [
                'id' => (string) $driver['id'],
                'name' => (string) $driver['name'],
                'driver_type' => $driver['driver_type'] ?? null,
            ])->all()),
            'truckTypesStoreUrl' => $capabilities->allowsMutate($company, CompanyCapabilities::OWNFLEET_TRUCK_TYPES)
                ? route('branch.truck-types.store', absolute: false)
                : null,
            'tyreLayoutsStoreUrl' => $allowsOwn ? route('branch.tyre-layouts.store', absolute: false) : null,
        ];
    }
}
