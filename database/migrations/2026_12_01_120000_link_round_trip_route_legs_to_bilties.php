<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * PO-P4-ROUND-TRIP-CUSTOMER: each loaded Round Trip leg points at the Bilty that bills it, so a
 * loaded return leg can carry its own Billing Customer on a sibling Bilty of the same Trip.
 *
 * Historical Round Trips recorded every leg on the Trip's primary Bilty; their loaded legs are
 * backfilled to that Bilty so both legs keep the single original Billing Customer.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('trip_route_legs', function (Blueprint $table): void {
            $table->uuid('lorry_receipt_id')->nullable()->after('trip_id');

            $table->foreign(['company_id', 'lorry_receipt_id'], 'trip_route_legs_company_lr_fk')
                ->references(['company_id', 'id'])
                ->on('lorry_receipts')
                ->restrictOnDelete();
            $table->index(['company_id', 'lorry_receipt_id'], 'trip_route_legs_company_lr_idx');
        });

        // PostgreSQL uses UPDATE … FROM; MySQL uses UPDATE … JOIN.
        if (DB::connection()->getDriverName() === 'pgsql') {
            DB::statement('
                UPDATE trip_route_legs AS leg
                SET lorry_receipt_id = t.lorry_receipt_id
                FROM trips AS t
                WHERE t.id = leg.trip_id
                  AND t.company_id = leg.company_id
                  AND t.lorry_receipt_id IS NOT NULL
                  AND leg.is_empty_leg = false
                  AND leg.lorry_receipt_id IS NULL
            ');
        } else {
            DB::statement('
                UPDATE trip_route_legs AS leg
                INNER JOIN trips AS t
                    ON t.id = leg.trip_id
                    AND t.company_id = leg.company_id
                SET leg.lorry_receipt_id = t.lorry_receipt_id
                WHERE t.lorry_receipt_id IS NOT NULL
                  AND leg.is_empty_leg = 0
                  AND leg.lorry_receipt_id IS NULL
            ');
        }
    }

    public function down(): void
    {
        Schema::table('trip_route_legs', function (Blueprint $table): void {
            $table->dropForeign('trip_route_legs_company_lr_fk');
            $table->dropIndex('trip_route_legs_company_lr_idx');
            $table->dropColumn('lorry_receipt_id');
        });
    }
};
