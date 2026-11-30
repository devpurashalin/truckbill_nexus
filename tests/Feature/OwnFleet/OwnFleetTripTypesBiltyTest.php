<?php

declare(strict_types=1);

use App\Domains\Auth\WebSessionService;
use App\Domains\Company\CompanyWorkspaceService;
use App\Domains\Consignment\Enums\FreightRateSemantics;
use App\Domains\Consignment\Enums\FreightRateType;
use App\Domains\Consignment\Enums\LrWorkflowContext;
use App\Domains\Master\Catalogue\Enums\OwnerCatalogueType;
use App\Domains\OwnFleet\Enums\TripStatus;
use App\Domains\OwnFleet\Trip\TripExpenseService;
use App\Domains\Rbac\Enums\PermissionDomain;
use App\Domains\Rbac\PermissionCodes;
use App\Domains\Rbac\RoleAssignmentService;
use App\Models\CustomerWebSession;
use App\Models\DriverAdvanceEntry;
use App\Models\LorryReceipt;
use App\Models\OwnerCatalogueItem;
use App\Models\Role;
use App\Models\Station;
use App\Models\Trip;
use App\Models\TripDrop;
use App\Models\TripDropPickupAllocation;
use App\Models\TripExpense;
use App\Models\TripPickup;
use App\Models\TripRouteLeg;
use App\Models\User;
use App\Models\Vehicle;
use App\Support\Audit\AuditEntry;
use App\Support\Tenant\TenantContextHolder;
use Database\Seeders\RbacSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;

require_once __DIR__.'/../../Support/OwnFleetTripHelpers.php';

beforeEach(function () {
    TenantContextHolder::clear();
    Cache::flush();
    (new RbacSeeder)->run();
    (new SubscriptionCatalogueSeeder)->run();
});

afterEach(function () {
    TenantContextHolder::clear();
});

function ownFleetHttpAs(User $user, array $ctx): void
{
    test()->flushSession();
    CustomerWebSession::query()->where('user_id', $user->id)->delete();
    test()->actingAs($user);
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($ctx['company'], $ctx['branch']);
}

function ownFleetMidStation(array $ctx, string $name = 'Mid Junction'): Station
{
    return Station::factory()->create([
        'owner_user_id' => $ctx['owner']->id,
        'name' => $name,
        'is_active' => true,
    ]);
}

function ownFleetNoFreightViewer(array $ctx): User
{
    $workspace = app(CompanyWorkspaceService::class);
    $rbac = app(RoleAssignmentService::class);

    $viewer = User::factory()->customer()->create(['password' => Hash::make('no-freight-secret')]);
    $membership = $workspace->addMembership($ctx['company'], $viewer, 'Join no freight');
    $assignment = $workspace->assignBranch($membership, $ctx['branch'], 'Assign no freight');
    $rbac->assignCustomerBranchRole(
        $ctx['owner'],
        $membership,
        $ctx['branch'],
        $assignment,
        Role::query()->where('slug', 'customer.viewer_no_freight')->where('domain', PermissionDomain::Customer->value)->firstOrFail(),
        'Grant no-freight viewer',
    );

    foreach ([
        PermissionCodes::LR_VIEW,
        PermissionCodes::TRIP_VIEW,
    ] as $code) {
        tripGrant('customer.viewer_no_freight', $code);
    }

    return $viewer;
}

test('one way ownfleet bilty creates and edits trip atomically without posting financial estimates', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $customer = tripCreateBillingCustomer($ctx, 'AACCP1001A');

    ownFleetHttpAs($ctx['member'], $ctx);
    $this->post(route('branch.lorry-receipts.store'), [
        'form_mode' => 'truck',
        'vehicle_id' => $ctx['vehicle']->id,
        'driver_party_id' => $ctx['primaryDriver']->id,
        'billing_customer_party_id' => $customer->id,
        'lr_date' => now()->toDateString(),
        'from_station_id' => $ctx['fromStation']->id,
        'to_station_id' => $ctx['toStation']->id,
        'trip_type' => 'one_way',
        'start_at' => now()->format('Y-m-d\TH:i'),
        'expected_end_at' => now()->addDay()->format('Y-m-d\TH:i'),
        'planned_starting_odometer' => '10200.0',
        'expected_distance' => '450.0',
        'planned_mileage_km_per_liter' => '4.50',
        'planned_diesel_liters' => '100.00',
        'diesel_rate_per_liter' => '95.00',
        'diesel_budget' => '9500.00',
        'planned_driver_advance' => '2500.00',
        'planning_notes' => 'One way highway plan',
        'goods' => [[
            'goods_type_id' => $ctx['goodsType']->id,
            'package_type_id' => $ctx['packageType']->id,
            'goods_description' => 'One way steel plates',
            'package_count' => 10,
            'actual_weight' => '5000.000',
            'charged_weight' => '5500.000',
            'freight_rate_type' => FreightRateType::PerChargedWeight->value,
            'rate_semantics' => FreightRateSemantics::WeightMt->value,
            'freight_rate' => '3000.00',
            'goods_value' => '250000.00',
        ]],
    ])->assertRedirect();

    $lr = LorryReceipt::query()
        ->where('company_id', $ctx['company']->id)
        ->latest('created_at')
        ->firstOrFail();
    $trip = Trip::query()->where('id', $lr->trip_id)->firstOrFail();

    expect($lr->workflow_context)->toBe(LrWorkflowContext::OwnFleet)
        ->and($lr->freight_total)->toBe('16500.00')
        ->and($trip->trip_type)->toBe('one_way')
        ->and($trip->status)->toBe(TripStatus::Pending)
        ->and($trip->diesel_budget)->toBe('9500.00')
        ->and($trip->planned_driver_advance)->toBe('2500.00')
        ->and(TripExpense::query()->where('trip_id', $trip->id)->count())->toBe(0)
        ->and(DriverAdvanceEntry::query()->where('trip_id', $trip->id)->count())->toBe(0);

    // Edit with temporary substitute driver keeps vehicle primary driver untouched.
    ownFleetHttpAs($ctx['member'], $ctx);
    $this->patch(route('branch.lorry-receipts.update', [$lr]), [
        'form_mode' => 'truck',
        'vehicle_id' => $ctx['vehicle']->id,
        'driver_party_id' => $ctx['substituteDriver']->id,
        'use_substitute_driver' => '1',
        'substitute_driver_party_id' => $ctx['substituteDriver']->id,
        'billing_customer_party_id' => $customer->id,
        'lr_date' => now()->toDateString(),
        'from_station_id' => $ctx['fromStation']->id,
        'to_station_id' => $ctx['toStation']->id,
        'trip_type' => 'one_way',
        'expected_distance' => '480.0',
        'diesel_budget' => '10000.00',
        'goods' => [[
            'goods_type_id' => $ctx['goodsType']->id,
            'package_type_id' => $ctx['packageType']->id,
            'goods_description' => 'One way steel plates updated',
            'package_count' => 10,
            'actual_weight' => '5000.000',
            'charged_weight' => '6000.000',
            'freight_rate_type' => FreightRateType::PerChargedWeight->value,
            'rate_semantics' => FreightRateSemantics::WeightMt->value,
            'freight_rate' => '3000.00',
        ]],
    ])->assertRedirect();

    $lr->refresh();
    $trip->refresh();
    $ctx['vehicle']->refresh();

    expect($lr->freight_total)->toBe('18000.00')
        ->and($trip->driver_party_id)->toBe($ctx['substituteDriver']->id)
        ->and($trip->substitute_driver_party_id)->toBe($ctx['substituteDriver']->id)
        ->and($ctx['vehicle']->primary_driver_party_id)->toBe($ctx['primaryDriver']->id)
        ->and($trip->diesel_budget)->toBe('10000.00');
});

test('round trip ownfleet validates closed sequential legs, supports empty and loaded return, and edits cleanly', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $customer = tripCreateBillingCustomer($ctx, 'AACCP1002B');
    $mid = ownFleetMidStation($ctx);

    // Reject unclosed loop (Leg 2 goes to Mid instead of Origin).
    ownFleetHttpAs($ctx['member'], $ctx);
    $this->post(route('branch.lorry-receipts.store'), [
        'form_mode' => 'truck',
        'vehicle_id' => $ctx['vehicle']->id,
        'billing_customer_party_id' => $customer->id,
        'trip_type' => 'round_trip',
        'route_legs' => [
            [
                'from_station_id' => $ctx['fromStation']->id,
                'to_station_id' => $ctx['toStation']->id,
                'is_empty_leg' => false,
                'actual_weight' => '4000.000',
                'charged_weight' => '4000.000',
                'freight_rate_type' => FreightRateType::FixedAmount->value,
                'freight_rate' => '15000',
            ],
            [
                'from_station_id' => $ctx['toStation']->id,
                'to_station_id' => $mid->id,
                'is_empty_leg' => true,
            ],
        ],
    ])->assertSessionHasErrors('route_legs.1.to_station_id');

    expect(LorryReceipt::query()->where('company_id', $ctx['company']->id)->count())->toBe(0);

    // Reject non-sequential legs (Leg 2 starts at Mid instead of ToStation).
    ownFleetHttpAs($ctx['member'], $ctx);
    $this->post(route('branch.lorry-receipts.store'), [
        'form_mode' => 'truck',
        'vehicle_id' => $ctx['vehicle']->id,
        'billing_customer_party_id' => $customer->id,
        'trip_type' => 'round_trip',
        'route_legs' => [
            [
                'from_station_id' => $ctx['fromStation']->id,
                'to_station_id' => $ctx['toStation']->id,
                'is_empty_leg' => false,
                'actual_weight' => '4000.000',
                'charged_weight' => '4000.000',
                'freight_rate_type' => FreightRateType::FixedAmount->value,
                'freight_rate' => '15000',
            ],
            [
                'from_station_id' => $mid->id,
                'to_station_id' => $ctx['fromStation']->id,
                'is_empty_leg' => true,
            ],
        ],
    ])->assertSessionHasErrors('route_legs.1.from_station_id');

    // Valid Round Trip with Empty Return derives distance & saves 2 legs.
    ownFleetHttpAs($ctx['member'], $ctx);
    $this->post(route('branch.lorry-receipts.store'), [
        'form_mode' => 'truck',
        'vehicle_id' => $ctx['vehicle']->id,
        'billing_customer_party_id' => $customer->id,
        'lr_date' => now()->toDateString(),
        'trip_type' => 'round_trip',
        'route_legs' => [
            [
                'from_station_id' => $ctx['fromStation']->id,
                'to_station_id' => $ctx['toStation']->id,
                'goods_type_id' => $ctx['goodsType']->id,
                'package_type_id' => $ctx['packageType']->id,
                'goods_description' => 'Outward turbines',
                'package_count' => 4,
                'actual_weight' => '4000.000',
                'charged_weight' => '4000.000',
                'freight_rate_type' => FreightRateType::PerChargedWeight->value,
                'rate_semantics' => FreightRateSemantics::WeightMt->value,
                'freight_rate' => '4000',
                'distance_km' => '210',
                'is_return_leg' => false,
                'is_empty_leg' => false,
            ],
            [
                'from_station_id' => $ctx['toStation']->id,
                'to_station_id' => $ctx['fromStation']->id,
                'distance_km' => '215',
                'is_return_leg' => true,
                'is_empty_leg' => true,
            ],
        ],
    ])->assertRedirect();

    $lr = LorryReceipt::query()->where('company_id', $ctx['company']->id)->latest('created_at')->firstOrFail();
    $trip = Trip::query()->where('id', $lr->trip_id)->firstOrFail();
    $legs = TripRouteLeg::query()->where('trip_id', $trip->id)->orderBy('sequence_no')->get();

    expect($trip->trip_type)->toBe('round_trip')
        ->and($trip->expected_distance)->toBe('425.0')
        ->and($lr->freight_total)->toBe('16000.00')
        ->and($legs)->toHaveCount(2)
        ->and($legs[0]->is_empty_leg)->toBeFalse()
        ->and($legs[1]->is_empty_leg)->toBeTrue();

    // Edit Pending Round Trip into 3-leg closed loop (Origin -> Mid -> To -> Origin) with loaded return.
    ownFleetHttpAs($ctx['member'], $ctx);
    $this->patch(route('branch.lorry-receipts.update', [$lr]), [
        'form_mode' => 'truck',
        'vehicle_id' => $ctx['vehicle']->id,
        'driver_party_id' => $ctx['primaryDriver']->id,
        'billing_customer_party_id' => $customer->id,
        'lr_date' => now()->toDateString(),
        'trip_type' => 'round_trip',
        'route_legs' => [
            [
                'from_station_id' => $ctx['fromStation']->id,
                'to_station_id' => $mid->id,
                'goods_description' => 'Outward Leg 1',
                'actual_weight' => '3000.000',
                'charged_weight' => '3000.000',
                'freight_rate_type' => FreightRateType::FixedAmount->value,
                'rate_semantics' => FreightRateSemantics::WeightMt->value,
                'freight_rate' => '10000',
                'distance_km' => '120',
                'is_return_leg' => false,
                'is_empty_leg' => false,
            ],
            [
                'from_station_id' => $mid->id,
                'to_station_id' => $ctx['toStation']->id,
                'is_return_leg' => false,
                'is_empty_leg' => true,
                'distance_km' => '140',
            ],
            [
                'from_station_id' => $ctx['toStation']->id,
                'to_station_id' => $ctx['fromStation']->id,
                'goods_description' => 'Loaded Return Leg',
                'actual_weight' => '2500.000',
                'charged_weight' => '2500.000',
                'freight_rate_type' => FreightRateType::FixedAmount->value,
                'rate_semantics' => FreightRateSemantics::WeightMt->value,
                'freight_rate' => '8500',
                'distance_km' => '250',
                'is_return_leg' => true,
                'is_empty_leg' => false,
            ],
        ],
    ])->assertRedirect();

    $lr->refresh();
    $updatedLegs = TripRouteLeg::query()->where('trip_id', $trip->id)->whereNull('deleted_at')->orderBy('sequence_no')->get();
    expect($lr->freight_total)->toBe('18500.00')
        ->and($updatedLegs)->toHaveCount(3)
        ->and($updatedLegs[2]->is_return_leg)->toBeTrue()
        ->and($updatedLegs[2]->freight_amount)->toBe('8500.00');
});

test('multi-point supports 1-to-N, N-to-1, N-to-N, enforces weight balance, and manages sibling bilties atomically', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $customer = tripCreateBillingCustomer($ctx, 'AACCP1003C');
    $mid = ownFleetMidStation($ctx, 'Transfer Point');

    // Reject imbalanced weights (Pickup 5000 KG vs Drop allocation 4000 KG).
    ownFleetHttpAs($ctx['member'], $ctx);
    $this->post(route('branch.lorry-receipts.store'), [
        'form_mode' => 'truck',
        'vehicle_id' => $ctx['vehicle']->id,
        'billing_customer_party_id' => $customer->id,
        'trip_type' => 'multi_point',
        'multi_point_mode' => 'builder',
        'multi_point_pickups' => [[
            'pickup_code' => 'P001',
            'station_id' => $ctx['fromStation']->id,
            'weight' => '5000.000',
            'pickup_date' => now()->toDateString(),
        ]],
        'multi_point_drops' => [[
            'drop_code' => 'D001',
            'station_id' => $ctx['toStation']->id,
            'allocations' => [[
                'pickup_index' => 0,
                'actual_weight' => '4000.000',
                'charged_weight' => '4000.000',
                'freight_rate_type' => FreightRateType::FixedAmount->value,
                'rate_semantics' => FreightRateSemantics::WeightMt->value,
                'freight_rate' => '12000',
            ]],
        ]],
    ])->assertSessionHasErrors('multi_point_drops');

    expect(LorryReceipt::query()->where('company_id', $ctx['company']->id)->count())->toBe(0)
        ->and(Trip::query()->where('company_id', $ctx['company']->id)->count())->toBe(0);

    // Reject duplicate pickup allocation inside same drop.
    ownFleetHttpAs($ctx['member'], $ctx);
    $this->post(route('branch.lorry-receipts.store'), [
        'form_mode' => 'truck',
        'vehicle_id' => $ctx['vehicle']->id,
        'billing_customer_party_id' => $customer->id,
        'trip_type' => 'multi_point',
        'multi_point_mode' => 'builder',
        'multi_point_pickups' => [[
            'pickup_code' => 'P001',
            'station_id' => $ctx['fromStation']->id,
            'weight' => '5000.000',
            'pickup_date' => now()->toDateString(),
        ]],
        'multi_point_drops' => [[
            'drop_code' => 'D001',
            'station_id' => $ctx['toStation']->id,
            'allocations' => [
                [
                    'pickup_index' => 0,
                    'actual_weight' => '2500.000',
                    'charged_weight' => '2500.000',
                    'freight_rate_type' => FreightRateType::FixedAmount->value,
                    'freight_rate' => '6000',
                ],
                [
                    'pickup_index' => 0,
                    'actual_weight' => '2500.000',
                    'charged_weight' => '2500.000',
                    'freight_rate_type' => FreightRateType::FixedAmount->value,
                    'freight_rate' => '6000',
                ],
            ],
        ]],
    ])->assertSessionHasErrors('multi_point_drops.0.allocations.1.pickup_index');

    // Valid N->N (2 Pickups -> 2 Drops generating 3 sibling Bilties on 1 shared Trip).
    ownFleetHttpAs($ctx['member'], $ctx);
    $this->post(route('branch.lorry-receipts.store'), [
        'form_mode' => 'truck',
        'vehicle_id' => $ctx['vehicle']->id,
        'billing_customer_party_id' => $customer->id,
        'lr_date' => now()->toDateString(),
        'lr_number' => 'MP-TEST-01',
        'trip_type' => 'multi_point',
        'multi_point_mode' => 'builder',
        'multi_point_pickups' => [
            [
                'pickup_code' => 'P001',
                'station_id' => $ctx['fromStation']->id,
                'weight' => '5000.000',
                'pickup_date' => now()->toDateString(),
                'goods_description' => 'Coils A',
            ],
            [
                'pickup_code' => 'P002',
                'station_id' => $mid->id,
                'weight' => '3000.000',
                'pickup_date' => now()->toDateString(),
                'goods_description' => 'Drums B',
            ],
        ],
        'multi_point_drops' => [
            [
                'drop_code' => 'D001',
                'station_id' => $ctx['toStation']->id,
                'allocations' => [
                    [
                        'pickup_index' => 0,
                        'actual_weight' => '3000.000',
                        'charged_weight' => '3000.000',
                        'freight_rate_type' => FreightRateType::PerChargedWeight->value,
                        'rate_semantics' => FreightRateSemantics::WeightMt->value,
                        'freight_rate' => '2000',
                        'distance' => '300',
                    ],
                    [
                        'pickup_index' => 1,
                        'actual_weight' => '3000.000',
                        'charged_weight' => '3000.000',
                        'freight_rate_type' => FreightRateType::FixedAmount->value,
                        'rate_semantics' => FreightRateSemantics::WeightMt->value,
                        'freight_rate' => '7500',
                        'distance' => '150',
                    ],
                ],
            ],
            [
                'drop_code' => 'D002',
                'station_id' => $mid->id,
                'allocations' => [
                    [
                        'pickup_index' => 0,
                        'actual_weight' => '2000.000',
                        'charged_weight' => '2000.000',
                        'freight_rate_type' => FreightRateType::FixedAmount->value,
                        'rate_semantics' => FreightRateSemantics::WeightMt->value,
                        'freight_rate' => '4500',
                        'distance' => '120',
                    ],
                ],
            ],
        ],
    ])->assertRedirect();

    $trip = Trip::query()->where('company_id', $ctx['company']->id)->whereNull('deleted_at')->firstOrFail();
    $bilties = LorryReceipt::query()
        ->where('trip_id', $trip->id)
        ->whereNull('deleted_at')
        ->orderBy('trip_sequence_no')
        ->get();

    expect($trip->trip_type)->toBe('multi_point')
        ->and($trip->expected_distance)->toBe('570.0')
        ->and($bilties)->toHaveCount(3)
        ->and($bilties->pluck('lr_number')->all())->toBe(['MP-TEST-01-1', 'MP-TEST-01-2', 'MP-TEST-01-3'])
        ->and($bilties->pluck('billing_customer_party_id')->unique()->all())->toBe([$customer->id])
        ->and($bilties[0]->trip_pickup_code.'->'.$bilties[0]->trip_drop_code)->toBe('P001->D001')
        ->and($bilties[0]->freight_total)->toBe('6000.00')
        ->and($bilties[1]->trip_pickup_code.'->'.$bilties[1]->trip_drop_code)->toBe('P002->D001')
        ->and($bilties[2]->trip_pickup_code.'->'.$bilties[2]->trip_drop_code)->toBe('P001->D002')
        ->and(TripPickup::query()->where('trip_id', $trip->id)->whereNull('deleted_at')->count())->toBe(2)
        ->and(TripDrop::query()->where('trip_id', $trip->id)->whereNull('deleted_at')->count())->toBe(2)
        ->and(TripDropPickupAllocation::query()->where('trip_id', $trip->id)->whereNull('deleted_at')->count())->toBe(3);

    // Edit Pending Multi-Point into N->1 (2 pickups consolidated into 1 drop = 2 sibling Bilties):
    // verifies surplus 3rd sibling Bilty is soft-deleted with Audit record.
    ownFleetHttpAs($ctx['member'], $ctx);
    $this->patch(route('branch.lorry-receipts.update', [$bilties[0]]), [
        'form_mode' => 'truck',
        'vehicle_id' => $ctx['vehicle']->id,
        'driver_party_id' => $ctx['primaryDriver']->id,
        'billing_customer_party_id' => $customer->id,
        'lr_date' => now()->toDateString(),
        'trip_type' => 'multi_point',
        'multi_point_mode' => 'builder',
        'multi_point_pickups' => [
            [
                'pickup_code' => 'P001',
                'station_id' => $ctx['fromStation']->id,
                'weight' => '5000.000',
                'pickup_date' => now()->toDateString(),
            ],
            [
                'pickup_code' => 'P002',
                'station_id' => $mid->id,
                'weight' => '3000.000',
                'pickup_date' => now()->toDateString(),
            ],
        ],
        'multi_point_drops' => [[
            'drop_code' => 'D001',
            'station_id' => $ctx['toStation']->id,
            'allocations' => [
                [
                    'pickup_index' => 0,
                    'actual_weight' => '5000.000',
                    'charged_weight' => '5000.000',
                    'freight_rate_type' => FreightRateType::FixedAmount->value,
                    'rate_semantics' => FreightRateSemantics::WeightMt->value,
                    'freight_rate' => '11000',
                ],
                [
                    'pickup_index' => 1,
                    'actual_weight' => '3000.000',
                    'charged_weight' => '3000.000',
                    'freight_rate_type' => FreightRateType::FixedAmount->value,
                    'rate_semantics' => FreightRateSemantics::WeightMt->value,
                    'freight_rate' => '8000',
                ],
            ],
        ]],
    ])->assertRedirect();

    $remaining = LorryReceipt::query()->where('trip_id', $trip->id)->whereNull('deleted_at')->get();
    $deletedSurplus = LorryReceipt::withTrashed()->find($bilties[2]->id);

    expect($remaining)->toHaveCount(2)
        ->and($deletedSurplus?->trashed())->toBeTrue()
        ->and(AuditEntry::query()->where('subject_id', $bilties[2]->id)->exists())->toBeTrue();
});

test('trip type switching clears incompatible route structures and structural locks block changes after expenses', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $customer = tripCreateBillingCustomer($ctx, 'AACCP1004D');
    $mid = ownFleetMidStation($ctx);

    // Start as 1->N Multi-Point (2 sibling Bilties).
    ownFleetHttpAs($ctx['member'], $ctx);
    $this->post(route('branch.lorry-receipts.store'), [
        'form_mode' => 'truck',
        'vehicle_id' => $ctx['vehicle']->id,
        'billing_customer_party_id' => $customer->id,
        'lr_date' => now()->toDateString(),
        'trip_type' => 'multi_point',
        'multi_point_mode' => 'builder',
        'multi_point_pickups' => [[
            'pickup_code' => 'P001',
            'station_id' => $ctx['fromStation']->id,
            'weight' => '4000.000',
            'pickup_date' => now()->toDateString(),
        ]],
        'multi_point_drops' => [
            [
                'drop_code' => 'D001',
                'station_id' => $mid->id,
                'allocations' => [[
                    'pickup_index' => 0,
                    'actual_weight' => '1500.000',
                    'charged_weight' => '1500.000',
                    'freight_rate_type' => FreightRateType::FixedAmount->value,
                    'freight_rate' => '5000',
                ]],
            ],
            [
                'drop_code' => 'D002',
                'station_id' => $ctx['toStation']->id,
                'allocations' => [[
                    'pickup_index' => 0,
                    'actual_weight' => '2500.000',
                    'charged_weight' => '2500.000',
                    'freight_rate_type' => FreightRateType::FixedAmount->value,
                    'freight_rate' => '9000',
                ]],
            ],
        ],
    ])->assertRedirect();

    $trip = Trip::query()->where('company_id', $ctx['company']->id)->whereNull('deleted_at')->firstOrFail();
    $leadLr = LorryReceipt::query()->where('trip_id', $trip->id)->where('trip_sequence_no', 1)->firstOrFail();

    // Switch Multi-Point -> One Way on Pending Bilty.
    ownFleetHttpAs($ctx['member'], $ctx);
    $this->patch(route('branch.lorry-receipts.update', [$leadLr]), [
        'form_mode' => 'truck',
        'vehicle_id' => $ctx['vehicle']->id,
        'driver_party_id' => $ctx['primaryDriver']->id,
        'billing_customer_party_id' => $customer->id,
        'lr_date' => now()->toDateString(),
        'from_station_id' => $ctx['fromStation']->id,
        'to_station_id' => $ctx['toStation']->id,
        'trip_type' => 'one_way',
        'goods' => [[
            'goods_type_id' => $ctx['goodsType']->id,
            'package_type_id' => $ctx['packageType']->id,
            'goods_description' => 'Switched back to One Way',
            'package_count' => 8,
            'actual_weight' => '4000.000',
            'charged_weight' => '4000.000',
            'freight_rate_type' => FreightRateType::FixedAmount->value,
            'rate_semantics' => FreightRateSemantics::WeightMt->value,
            'freight_rate' => '14000',
        ]],
    ])->assertRedirect();

    $trip->refresh();
    $leadLr->refresh();
    expect($trip->trip_type)->toBe('one_way')
        ->and($leadLr->trip_pickup_code)->toBeNull()
        ->and($leadLr->trip_drop_code)->toBeNull()
        ->and(LorryReceipt::query()->where('trip_id', $trip->id)->whereNull('deleted_at')->count())->toBe(1)
        ->and(TripPickup::query()->where('trip_id', $trip->id)->whereNull('deleted_at')->count())->toBe(0)
        ->and(TripDrop::query()->where('trip_id', $trip->id)->whereNull('deleted_at')->count())->toBe(0)
        ->and(TripDropPickupAllocation::query()->where('trip_id', $trip->id)->whereNull('deleted_at')->count())->toBe(0);

    // Record an expense on the Pending Trip -> structural Trip Type switch must now be locked!
    $toll = OwnerCatalogueItem::factory()->create([
        'owner_user_id' => $ctx['owner']->id,
        'catalogue_type' => OwnerCatalogueType::ExpenseCategory->value,
        'name' => 'Toll Gate',
        'code' => 'TOLLG',
        'is_active' => true,
    ]);
    app(TripExpenseService::class)->add($trip, $ctx['member'], [
        'expense_category_id' => $toll->id,
        'expense_date' => now()->toDateString(),
        'amount' => '650',
    ]);

    ownFleetHttpAs($ctx['member'], $ctx);
    $this->patch(route('branch.lorry-receipts.update', [$leadLr]), [
        'form_mode' => 'truck',
        'vehicle_id' => $ctx['vehicle']->id,
        'driver_party_id' => $ctx['primaryDriver']->id,
        'billing_customer_party_id' => $customer->id,
        'lr_date' => now()->toDateString(),
        'trip_type' => 'round_trip',
        'route_legs' => [
            [
                'from_station_id' => $ctx['fromStation']->id,
                'to_station_id' => $ctx['toStation']->id,
                'actual_weight' => '4000.000',
                'charged_weight' => '4000.000',
                'freight_rate_type' => FreightRateType::FixedAmount->value,
                'freight_rate' => '14000',
            ],
            [
                'from_station_id' => $ctx['toStation']->id,
                'to_station_id' => $ctx['fromStation']->id,
                'is_empty_leg' => true,
            ],
        ],
    ])->assertSessionHasErrors('trip_type');
});

test('active vehicle trip overlap is rejected atomically and no-freight users never receive route or budget amounts', function () {
    $ctx = tripWorkspace();
    tripActivate($ctx['company'], $ctx['branch']);
    $customer = tripCreateBillingCustomer($ctx, 'AACCP1005E');

    ownFleetHttpAs($ctx['member'], $ctx);
    $this->post(route('branch.lorry-receipts.store'), [
        'form_mode' => 'truck',
        'vehicle_id' => $ctx['vehicle']->id,
        'billing_customer_party_id' => $customer->id,
        'lr_date' => now()->toDateString(),
        'trip_type' => 'round_trip',
        'diesel_budget' => '7500.00',
        'planned_driver_advance' => '2000.00',
        'route_legs' => [
            [
                'from_station_id' => $ctx['fromStation']->id,
                'to_station_id' => $ctx['toStation']->id,
                'goods_description' => 'First active round trip',
                'actual_weight' => '3000.000',
                'charged_weight' => '3000.000',
                'freight_rate_type' => FreightRateType::FixedAmount->value,
                'freight_rate' => '11000',
            ],
            [
                'from_station_id' => $ctx['toStation']->id,
                'to_station_id' => $ctx['fromStation']->id,
                'is_empty_leg' => true,
            ],
        ],
    ])->assertRedirect();

    $existingLr = LorryReceipt::query()->where('company_id', $ctx['company']->id)->firstOrFail();

    // Second creation on the SAME vehicle with an active Pending Trip must fail & roll back LR completely.
    ownFleetHttpAs($ctx['member'], $ctx);
    $this->post(route('branch.lorry-receipts.store'), [
        'form_mode' => 'truck',
        'vehicle_id' => $ctx['vehicle']->id,
        'billing_customer_party_id' => $customer->id,
        'lr_date' => now()->toDateString(),
        'from_station_id' => $ctx['fromStation']->id,
        'to_station_id' => $ctx['toStation']->id,
        'trip_type' => 'one_way',
        'goods' => [[
            'goods_type_id' => $ctx['goodsType']->id,
            'package_type_id' => $ctx['packageType']->id,
            'actual_weight' => '1000.000',
            'charged_weight' => '1000.000',
            'freight_rate_type' => FreightRateType::FixedAmount->value,
            'freight_rate' => '5000',
        ]],
    ])->assertSessionHasErrors('vehicle_id');

    expect(LorryReceipt::query()->where('company_id', $ctx['company']->id)->whereNull('deleted_at')->count())->toBe(1)
        ->and(Trip::query()->where('company_id', $ctx['company']->id)->whereNull('deleted_at')->count())->toBe(1);

    // No-Freight-View user receives redacted leg freight and planning budget amounts on Bilty Show & Print.
    $viewer = ownFleetNoFreightViewer($ctx);
    ownFleetHttpAs($viewer, $ctx);
    $this->get(route('branch.lorry-receipts.show', [$existingLr]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('permissions.can_view_freight', false)
            ->where('lorryReceipt.freight_total', null)
            ->where('linkedTrip.route_legs.0.freight_amount', null)
            ->where('linkedTrip.diesel_budget', null)
            ->where('linkedTrip.planned_driver_advance', null));

    ownFleetHttpAs($viewer, $ctx);
    $this->get(route('branch.lorry-receipts.print', [$existingLr]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('lorryReceipt.freight_total', null)
            ->where('lorryReceipt.trip_planning.route_legs.0.freight_amount', null));
});

test('cross-tenant isolation denies access to another company ownfleet round trip bilty', function () {
    $ctxA = tripWorkspace();
    tripActivate($ctxA['company'], $ctxA['branch']);
    $customerA = tripCreateBillingCustomer($ctxA, 'AACCP1006F');

    ownFleetHttpAs($ctxA['member'], $ctxA);
    $this->post(route('branch.lorry-receipts.store'), [
        'form_mode' => 'truck',
        'vehicle_id' => $ctxA['vehicle']->id,
        'billing_customer_party_id' => $customerA->id,
        'from_station_id' => $ctxA['fromStation']->id,
        'to_station_id' => $ctxA['toStation']->id,
        'trip_type' => 'one_way',
        'goods' => [[
            'goods_type_id' => $ctxA['goodsType']->id,
            'package_type_id' => $ctxA['packageType']->id,
            'actual_weight' => '1500.000',
            'charged_weight' => '1500.000',
            'freight_rate_type' => FreightRateType::FixedAmount->value,
            'freight_rate' => '9500',
        ]],
    ])->assertRedirect();

    $lrA = LorryReceipt::query()->where('company_id', $ctxA['company']->id)->firstOrFail();

    $ctxB = tripWorkspace();
    ownFleetHttpAs($ctxB['member'], $ctxB);
    $this->get(route('branch.lorry-receipts.show', [$lrA]))->assertNotFound();
    ownFleetHttpAs($ctxB['member'], $ctxB);
    $this->get(route('branch.lorry-receipts.edit', [$lrA]))->assertNotFound();
    ownFleetHttpAs($ctxB['member'], $ctxB);
    $this->patch(route('branch.lorry-receipts.update', [$lrA]), ['trip_type' => 'one_way'])->assertNotFound();
});
