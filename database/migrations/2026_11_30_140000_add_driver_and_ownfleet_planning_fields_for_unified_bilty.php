<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('lorry_receipts', function (Blueprint $table): void {
            if (! Schema::hasColumn('lorry_receipts', 'driver_party_id')) {
                $table->uuid('driver_party_id')->nullable()->after('vehicle_id');
                $table->foreign('driver_party_id', 'lorry_receipts_driver_party_fk')
                    ->references('id')
                    ->on('parties')
                    ->nullOnDelete();
                $table->index(['company_id', 'driver_party_id'], 'lorry_receipts_company_driver_idx');
            }
        });

        Schema::table('trips', function (Blueprint $table): void {
            if (! Schema::hasColumn('trips', 'trip_type')) {
                $table->string('trip_type', 24)->default('one_way')->after('status');
            }
            if (! Schema::hasColumn('trips', 'start_at')) {
                $table->timestampTz('start_at')->nullable()->after('departure_at');
            }
            if (! Schema::hasColumn('trips', 'planned_starting_odometer')) {
                $table->decimal('planned_starting_odometer', 12, 1)->nullable()->after('starting_odometer');
            }
            if (! Schema::hasColumn('trips', 'expected_distance')) {
                $table->decimal('expected_distance', 12, 1)->nullable()->after('trip_distance');
            }
            if (! Schema::hasColumn('trips', 'planned_diesel_liters')) {
                $table->decimal('planned_diesel_liters', 12, 2)->nullable()->after('expected_distance');
            }
            if (! Schema::hasColumn('trips', 'diesel_rate_per_liter')) {
                $table->decimal('diesel_rate_per_liter', 12, 2)->nullable()->after('planned_diesel_liters');
            }
            if (! Schema::hasColumn('trips', 'diesel_budget')) {
                $table->decimal('diesel_budget', 14, 2)->nullable()->after('diesel_rate_per_liter');
            }
            if (! Schema::hasColumn('trips', 'planned_mileage_km_per_liter')) {
                $table->decimal('planned_mileage_km_per_liter', 8, 2)->nullable()->after('diesel_budget');
            }
            if (! Schema::hasColumn('trips', 'planned_driver_advance')) {
                $table->decimal('planned_driver_advance', 14, 2)->nullable()->after('planned_mileage_km_per_liter');
            }
            if (! Schema::hasColumn('trips', 'planning_notes')) {
                $table->text('planning_notes')->nullable()->after('cancellation_remark');
            }
        });
    }

    public function down(): void
    {
        Schema::table('trips', function (Blueprint $table): void {
            $columns = array_values(array_filter([
                'trip_type',
                'start_at',
                'planned_starting_odometer',
                'expected_distance',
                'planned_diesel_liters',
                'diesel_rate_per_liter',
                'diesel_budget',
                'planned_mileage_km_per_liter',
                'planned_driver_advance',
                'planning_notes',
            ], fn (string $column): bool => Schema::hasColumn('trips', $column)));

            if ($columns !== []) {
                $table->dropColumn($columns);
            }
        });

        Schema::table('lorry_receipts', function (Blueprint $table): void {
            if (Schema::hasColumn('lorry_receipts', 'driver_party_id')) {
                $table->dropForeign('lorry_receipts_driver_party_fk');
                $table->dropIndex('lorry_receipts_company_driver_idx');
                $table->dropColumn('driver_party_id');
            }
        });
    }
};
