<?php

use App\Domains\Master\Party\DriverTypePolicy;
use App\Domains\Master\Party\Enums\DriverType;
use App\Domains\Master\Party\Enums\PartyRoleType;
use App\Domains\Master\Party\PartyService;
use App\Domains\Master\Vehicle\Enums\VehicleOwnership;
use App\Domains\Master\Vehicle\VehicleService;
use App\Domains\Subscription\Enums\SubscriptionModule;
use App\Models\Party;
use App\Models\PartyRole;
use App\Models\Vehicle;
use App\Support\Tenant\TenantContextHolder;
use Database\Seeders\RbacSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\TdsReferenceRulesSeeder;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

require_once __DIR__.'/../Support/OwnFleetTripHelpers.php';
require_once __DIR__.'/../Support/RbacPersonaHelpers.php';

beforeEach(function () {
    TenantContextHolder::clear();
    Cache::flush();
    (new RbacSeeder)->run();
    (new SubscriptionCatalogueSeeder)->run();
    (new TdsReferenceRulesSeeder)->run();
    $this->withoutMiddleware(PreventRequestForgery::class);
});

afterEach(function () {
    TenantContextHolder::clear();
});

/**
 * @return array<string, mixed>
 */
function driverTypeContext(array $modules): array
{
    $ctx = tripWorkspace($modules);
    tripActivate($ctx['company'], $ctx['branch']);

    return $ctx;
}

/**
 * @param  array<string, mixed>  $roleAttributes
 */
function createDriverParty(array $ctx, string $name, array $roleAttributes, ?SubscriptionModule $module = null): Party
{
    return app(PartyService::class)->create(
        $ctx['owner'],
        $ctx['company'],
        null,
        ['name' => $name, 'contact_number' => '98'.random_int(10000000, 99999999), 'state' => 'MH', 'city' => 'Pune'],
        [['role' => PartyRoleType::Driver->value, 'attributes' => $roleAttributes]],
        'Create driver',
        null,
        $module,
    );
}

function storedDriverType(Party $party): ?string
{
    return PartyRole::query()
        ->where('party_id', $party->id)
        ->where('role', PartyRoleType::Driver->value)
        ->firstOrFail()
        ->role_attributes['driver_type'] ?? null;
}

test('policy: Broker-only is Temporary only; OwnFleet and both-module companies may choose; Broker scope narrows both-module', function () {
    $policy = app(DriverTypePolicy::class);
    $brokerOnly = driverTypeContext([SubscriptionModule::Broker->value])['company'];
    $ownFleetOnly = driverTypeContext([SubscriptionModule::OwnFleet->value])['company'];
    $both = driverTypeContext([SubscriptionModule::Broker->value, SubscriptionModule::OwnFleet->value])['company'];

    expect($policy->allowedTypes($brokerOnly))->toBe([DriverType::Temporary])
        ->and($policy->isSelectable($brokerOnly))->toBeFalse()
        ->and($policy->defaultType($brokerOnly))->toBe(DriverType::Temporary)
        ->and($policy->allowedTypes($ownFleetOnly))->toBe([DriverType::Permanent, DriverType::Temporary])
        ->and($policy->isSelectable($ownFleetOnly))->toBeTrue()
        ->and($policy->allowedTypes($both))->toBe([DriverType::Permanent, DriverType::Temporary])
        ->and($policy->isSelectable($both))->toBeTrue()
        ->and($policy->allowedTypes($both, SubscriptionModule::Broker))->toBe([DriverType::Temporary])
        ->and($policy->isSelectable($both, SubscriptionModule::Broker))->toBeFalse()
        ->and($policy->allowedTypes($both, SubscriptionModule::OwnFleet))->toBe([DriverType::Permanent, DriverType::Temporary]);
});

test('Broker drivers are auto-assigned Temporary and a Permanent submission is rejected', function () {
    $ctx = driverTypeContext([SubscriptionModule::Broker->value]);

    $auto = createDriverParty($ctx, 'Broker Auto Driver', []);
    expect(storedDriverType($auto))->toBe('temporary');

    expect(fn () => createDriverParty($ctx, 'Broker Permanent Driver', [
        'driver_type' => 'permanent',
        'license_number' => 'MH14PERM0001',
        'joining_date' => '2024-01-01',
    ]))->toThrow(ValidationException::class, 'Permanent drivers are available only for OwnFleet');
});

test('OwnFleet requires an explicit Driver Type and accepts both values', function () {
    $ctx = driverTypeContext([SubscriptionModule::OwnFleet->value]);

    expect(fn () => createDriverParty($ctx, 'Untyped Driver', []))
        ->toThrow(ValidationException::class, 'Driver type is required');

    $permanent = createDriverParty($ctx, 'Fleet Permanent Driver', [
        'driver_type' => 'permanent',
        'license_number' => 'MH12PERM0002',
        'joining_date' => '2024-01-01',
    ]);
    $temporary = createDriverParty($ctx, 'Fleet Temporary Driver', ['driver_type' => 'temporary']);

    expect(storedDriverType($permanent))->toBe('permanent')
        ->and(storedDriverType($temporary))->toBe('temporary');
});

test('a Broker-scoped operation in a both-module company rejects Permanent while Driver Master accepts it', function () {
    $ctx = driverTypeContext([SubscriptionModule::Broker->value, SubscriptionModule::OwnFleet->value]);
    $permanentAttributes = ['driver_type' => 'permanent', 'license_number' => 'MH12PERM0003', 'joining_date' => '2024-01-01'];

    expect(fn () => createDriverParty($ctx, 'Broker Scoped Permanent', $permanentAttributes, SubscriptionModule::Broker))
        ->toThrow(ValidationException::class);

    $broker = createDriverParty($ctx, 'Broker Scoped Temporary', ['driver_type' => 'temporary'], SubscriptionModule::Broker);
    $unified = createDriverParty($ctx, 'Unified Master Permanent', $permanentAttributes);

    expect(storedDriverType($broker))->toBe('temporary')
        ->and(storedDriverType($unified))->toBe('permanent');
});

test('Quick Add endpoint enforces module_context and the options endpoint filters by driver type', function () {
    $ctx = driverTypeContext([SubscriptionModule::Broker->value, SubscriptionModule::OwnFleet->value]);
    $geo = geographyIdsFor();
    $as = fn () => rbacHttpAs($ctx['owner'], $ctx);
    $payload = fn (string $name, string $type, array $extra = []): array => [
        'name' => $name,
        'contact_number' => '98'.random_int(10000000, 99999999),
        'state_id' => $geo['state_id'],
        'city_id' => $geo['city_id'],
        'roles' => [['role' => 'driver', 'attributes' => array_merge(['driver_type' => $type], $extra)]],
    ];

    $as();
    $this->postJson(route('branch.parties.store'), $payload('Quick Broker Permanent', 'permanent', [
        'license_number' => 'MH12QUICK001',
        'joining_date' => '2024-01-01',
    ]) + ['module_context' => 'broker'])->assertStatus(422);

    $as();
    $this->postJson(route('branch.parties.store'), $payload('Quick Broker Temporary', 'temporary') + ['module_context' => 'broker'])
        ->assertCreated();

    $as();
    $this->postJson(route('branch.parties.store'), $payload('Quick Fleet Permanent', 'permanent', [
        'license_number' => 'MH12QUICK002',
        'joining_date' => '2024-01-01',
    ]) + ['module_context' => 'ownfleet'])->assertCreated();

    $as();
    $brokerNames = collect($this->getJson(route('branch.parties.options', ['role' => 'driver', 'driver_type' => 'temporary', 'limit' => 100]))
        ->assertOk()->json('data'))->pluck('name');
    $as();
    $allDrivers = collect($this->getJson(route('branch.parties.options', ['role' => 'driver', 'limit' => 100]))
        ->assertOk()->json('data'));

    expect($brokerNames->all())->toContain('Quick Broker Temporary')
        ->not->toContain('Quick Fleet Permanent')
        ->and($allDrivers->pluck('name')->all())->toContain('Quick Fleet Permanent', 'Quick Broker Temporary')
        ->and($allDrivers->firstWhere('name', 'Quick Fleet Permanent')['driver_type'])->toBe('permanent');
});

test('a stored Permanent type is preserved on edit even when the operation is Broker-scoped', function () {
    $ctx = driverTypeContext([SubscriptionModule::Broker->value, SubscriptionModule::OwnFleet->value]);
    $driver = createDriverParty($ctx, 'Lapsed Permanent Driver', [
        'driver_type' => 'permanent',
        'license_number' => 'MH12PERM0004',
        'joining_date' => '2024-01-01',
    ]);

    app(PartyService::class)->update(
        $ctx['owner'],
        $driver,
        ['name' => 'Lapsed Permanent Driver Renamed'],
        'Rename driver',
        [['role' => PartyRoleType::Driver->value, 'attributes' => [
            'license_number' => 'MH12PERM0004',
            'joining_date' => '2024-01-01',
        ]]],
        null,
        SubscriptionModule::Broker,
    );

    expect(storedDriverType($driver))->toBe('permanent');
});

test('Market vehicles accept only Temporary drivers while own vehicles accept both', function () {
    $ctx = driverTypeContext([SubscriptionModule::Broker->value, SubscriptionModule::OwnFleet->value]);
    $permanent = createDriverParty($ctx, 'Vehicle Permanent Driver', [
        'driver_type' => 'permanent',
        'license_number' => 'MH12PERM0005',
        'joining_date' => '2024-01-01',
    ]);
    $temporary = createDriverParty($ctx, 'Vehicle Temporary Driver', ['driver_type' => 'temporary']);
    $transporter = app(PartyService::class)->create(
        $ctx['owner'],
        $ctx['company'],
        null,
        ['name' => 'Vehicle Owner Transporter', 'contact_person' => 'Contact', 'contact_number' => '9876500777', 'pan' => 'ABCDE7777F', 'state' => 'MH', 'city' => 'Pune'],
        [['role' => PartyRoleType::Transporter->value, 'attributes' => [
            'pan' => 'ABCDE7777F',
            'pan_status' => 'active',
            'declaration' => true,
            'goods_vehicles_count' => 1,
        ]]],
        'Create transporter',
    );
    $vehicles = app(VehicleService::class);
    $marketPayload = fn (string $registration, string $driverId): array => [
        'registration_number' => $registration,
        'ownership' => VehicleOwnership::Market->value,
        'owner_party_id' => $transporter->id,
        'primary_driver_party_id' => $driverId,
        'is_active' => true,
    ];

    expect(fn () => $vehicles->create($ctx['owner'], $ctx['company'], null, $marketPayload('MH12MK1001', $permanent->id)))
        ->toThrow(ValidationException::class, 'Market vehicles can only be assigned a Temporary driver');

    $market = $vehicles->create($ctx['owner'], $ctx['company'], null, $marketPayload('MH12MK1002', $temporary->id));
    expect($market->primary_driver_party_id)->toBe($temporary->id)
        ->and(Vehicle::query()->find($ctx['vehicle']->id)->primary_driver_party_id)->toBe($ctx['primaryDriver']->id);
});

test('migration renames Market drivers to Temporary and keeps every relationship', function () {
    $ctx = driverTypeContext([SubscriptionModule::OwnFleet->value]);
    $party = createDriverParty($ctx, 'Legacy Market Driver', ['driver_type' => 'temporary']);
    $role = PartyRole::query()->where('party_id', $party->id)->where('role', 'driver')->firstOrFail();
    $vehicle = Vehicle::query()->findOrFail($ctx['vehicle']->id);
    $vehicle->forceFill(['primary_driver_party_id' => $party->id])->save();
    DB::table('party_roles')->where('id', $role->id)
        ->update(['role_attributes' => json_encode(['driver_type' => 'market', 'license_number' => 'MH12OLD0001'])]);
    $permanentRoleId = PartyRole::query()->where('party_id', $ctx['primaryDriver']->id)->where('role', 'driver')->value('id');

    $migration = require database_path('migrations/2026_11_30_000001_rename_market_driver_type_to_temporary.php');
    $migration->up();

    $migrated = PartyRole::query()->findOrFail($role->id);
    expect($migrated->role_attributes)->toEqual(['driver_type' => 'temporary', 'license_number' => 'MH12OLD0001'])
        ->and($migrated->party_id)->toBe($party->id)
        ->and(Vehicle::query()->find($vehicle->id)->primary_driver_party_id)->toBe($party->id)
        ->and(PartyRole::query()->findOrFail($permanentRoleId)->role_attributes['driver_type'])->not->toBe('market');

    $migration->down();

    expect(PartyRole::query()->findOrFail($role->id)->role_attributes['driver_type'])->toBe('market');
});
