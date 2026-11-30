<?php

use App\Models\Party;
use App\Models\PartyRole;

/**
 * Deterministic valid Indian registration numbers for HTTP/feature tests.
 */
function validVehicleRegistration(string $token): string
{
    $token = strtoupper(preg_replace('/[^A-Z0-9]/', '', $token) ?? '');
    $series = substr(str_pad($token, 2, 'X'), 0, 2);
    $number = str_pad((string) (abs(crc32($token)) % 10000), 4, '0', STR_PAD_LEFT);

    return 'MH12'.$series.$number;
}

/**
 * Truck Owner + Transporter role payloads sharing one tax profile, for fixtures where
 * the same party is both a vehicle owner and an agency payee.
 *
 * @param  array<string, mixed>  $attributes
 * @return list<array{role: string, attributes: array<string, mixed>}>
 */
function payeeRolesFor(array $attributes): array
{
    return [
        ['role' => 'truck_owner', 'attributes' => $attributes],
        ['role' => 'transporter', 'attributes' => $attributes],
    ];
}

/**
 * Give a party that only holds the Transporter role an identical active Truck Owner role,
 * so it can be selected as a vehicle owner and an owner-type Bilty payee.
 */
function ensureTruckOwnerRole(Party $party): Party
{
    $transporterRole = PartyRole::query()
        ->where('party_id', $party->id)
        ->where('role', 'transporter')
        ->firstOrFail();

    PartyRole::query()->firstOrCreate(
        ['party_id' => $party->id, 'role' => 'truck_owner'],
        ['company_id' => $party->company_id, 'role_attributes' => $transporterRole->role_attributes],
    );

    return $party;
}
