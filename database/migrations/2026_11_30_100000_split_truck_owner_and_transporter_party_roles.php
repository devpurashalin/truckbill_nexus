<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * The combined "Transporter / Truck owner" party role becomes two independent roles.
 *
 * Classification uses recorded relationships only:
 * - Truck Owner evidence: vehicle ownership, owner-type Bilty payees / hires, linked groups paid to the vehicle owner.
 * - Transporter evidence: agency-type Bilty payees / hires, linked groups paid to a non-owner, enquiry quotations,
 *   station default transporters and OwnFleet vendor expenses.
 *
 * A party with both kinds of evidence keeps its Transporter role and gains an identical Truck Owner role.
 * A party with only Truck Owner evidence is re-labelled. Parties without sufficient evidence keep the legacy
 * Transporter role untouched (history stays accessible) and are reported for reconciliation.
 * Party IDs, role attributes (PAN / TDS / declaration), vouchers and Book Balance entries are never rewritten.
 */
return new class extends Migration
{
    private const LEGACY_ROLE = 'transporter';

    private const OWNER_ROLE = 'truck_owner';

    public function up(): void
    {
        $owners = $this->ownerEvidence();
        $agencies = $this->agencyEvidence();
        $summary = ['truck_owner_only' => 0, 'both' => 0, 'transporter_only' => 0, 'unclassified' => []];

        DB::table('party_roles')
            ->where('role', self::LEGACY_ROLE)
            ->whereNull('deleted_at')
            ->chunkById(200, function ($roles) use ($owners, $agencies, &$summary): void {
                foreach ($roles as $role) {
                    $isOwner = isset($owners[$role->party_id]);
                    $isAgency = isset($agencies[$role->party_id]);

                    if ($isOwner && $isAgency) {
                        $this->copyAsTruckOwner($role);
                        $summary['both']++;
                    } elseif ($isOwner) {
                        DB::table('party_roles')->where('id', $role->id)->update(['role' => self::OWNER_ROLE]);
                        $summary['truck_owner_only']++;
                    } elseif ($isAgency) {
                        $summary['transporter_only']++;
                    } else {
                        $summary['unclassified'][] = $role->party_id;
                    }
                }
            });

        Log::info('Party role split: Truck Owner / Transporter classification completed.', [
            'truck_owner_only' => $summary['truck_owner_only'],
            'both' => $summary['both'],
            'transporter_only' => $summary['transporter_only'],
            'unclassified_count' => count($summary['unclassified']),
            'unclassified_party_ids' => $summary['unclassified'],
        ]);
    }

    public function down(): void
    {
        DB::table('party_roles')
            ->where('role', self::OWNER_ROLE)
            ->chunkById(200, function (Collection $roles): void {
                /** @var Collection<int, stdClass> $roles */
                foreach ($roles as $role) {
                    $hasLegacy = DB::table('party_roles')
                        ->where('party_id', $role->party_id)
                        ->where('role', self::LEGACY_ROLE)
                        ->exists();

                    if ($hasLegacy) {
                        DB::table('party_roles')->where('id', $role->id)->delete();
                    } else {
                        DB::table('party_roles')->where('id', $role->id)->update(['role' => self::LEGACY_ROLE]);
                    }
                }
            });
    }

    private function copyAsTruckOwner(stdClass $legacy): void
    {
        $exists = DB::table('party_roles')
            ->where('party_id', $legacy->party_id)
            ->where('role', self::OWNER_ROLE)
            ->exists();
        if ($exists) {
            return;
        }

        DB::table('party_roles')->insert([
            'id' => (string) Str::uuid(),
            'company_id' => $legacy->company_id,
            'party_id' => $legacy->party_id,
            'role' => self::OWNER_ROLE,
            'role_attributes' => $legacy->role_attributes,
            'deactivated_at' => $legacy->deactivated_at,
            'created_at' => $legacy->created_at,
            'updated_at' => $legacy->updated_at,
        ]);
    }

    /**
     * @return array<string, true>
     */
    private function ownerEvidence(): array
    {
        return $this->partyIdSet([
            DB::table('vehicles')->whereNotNull('owner_party_id')->select('owner_party_id as party_id'),
            DB::table('lorry_receipts')
                ->where('intended_payee_type', 'owner')
                ->whereNotNull('intended_payee_party_id')
                ->select('intended_payee_party_id as party_id'),
            DB::table('lorry_hires')
                ->join('lorry_receipts', 'lorry_receipts.id', '=', 'lorry_hires.lorry_receipt_id')
                ->where('lorry_receipts.intended_payee_type', 'owner')
                ->select('lorry_hires.transporter_party_id as party_id'),
            DB::table('linked_bilty_groups')
                ->join('vehicles', 'vehicles.id', '=', 'linked_bilty_groups.vehicle_id')
                ->whereColumn('vehicles.owner_party_id', 'linked_bilty_groups.payee_party_id')
                ->select('linked_bilty_groups.payee_party_id as party_id'),
        ]);
    }

    /**
     * @return array<string, true>
     */
    private function agencyEvidence(): array
    {
        return $this->partyIdSet([
            DB::table('lorry_receipts')
                ->where('intended_payee_type', 'agency')
                ->whereNotNull('intended_payee_party_id')
                ->select('intended_payee_party_id as party_id'),
            DB::table('lorry_hires')
                ->join('lorry_receipts', 'lorry_receipts.id', '=', 'lorry_hires.lorry_receipt_id')
                ->where('lorry_receipts.intended_payee_type', 'agency')
                ->select('lorry_hires.transporter_party_id as party_id'),
            DB::table('linked_bilty_groups')
                ->leftJoin('vehicles', 'vehicles.id', '=', 'linked_bilty_groups.vehicle_id')
                ->whereNotNull('linked_bilty_groups.payee_party_id')
                ->where(function ($query): void {
                    $query->whereNull('vehicles.owner_party_id')
                        ->orWhereColumn('vehicles.owner_party_id', '!=', 'linked_bilty_groups.payee_party_id');
                })
                ->select('linked_bilty_groups.payee_party_id as party_id'),
            DB::table('station_default_transporters')->select('default_transporter_party_id as party_id'),
            DB::table('enquiry_quotations')->select('transporter_party_id as party_id'),
            DB::table('trip_expenses')->whereNotNull('vendor_party_id')->select('vendor_party_id as party_id'),
            DB::table('vendor_expense_payments')->whereNotNull('vendor_party_id')->select('vendor_party_id as party_id'),
        ]);
    }

    /**
     * @param  list<Builder>  $queries
     * @return array<string, true>
     */
    private function partyIdSet(array $queries): array
    {
        $set = [];
        foreach ($queries as $query) {
            foreach ($query->distinct()->cursor() as $row) {
                if ($row->party_id !== null) {
                    $set[(string) $row->party_id] = true;
                }
            }
        }

        return $set;
    }
};
