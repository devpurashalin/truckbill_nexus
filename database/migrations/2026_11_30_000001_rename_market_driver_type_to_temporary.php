<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Driver Type "Market" becomes "Temporary". Only the stored classification changes: the Party,
 * its Driver role, and every vehicle, trip, Bilty and audit reference to it stay intact.
 */
return new class extends Migration
{
    public function up(): void
    {
        $this->renameDriverType('market', 'temporary');
    }

    public function down(): void
    {
        $this->renameDriverType('temporary', 'market');
    }

    private function renameDriverType(string $from, string $to): void
    {
        DB::table('party_roles')
            ->where('role', 'driver')
            ->orderBy('id')
            ->each(function (object $partyRole) use ($from, $to): void {
                $attributes = json_decode((string) $partyRole->role_attributes, true);
                if (! is_array($attributes) || ($attributes['driver_type'] ?? null) !== $from) {
                    return;
                }

                $attributes['driver_type'] = $to;
                DB::table('party_roles')
                    ->where('id', $partyRole->id)
                    ->update(['role_attributes' => json_encode($attributes)]);
            });
    }
};
