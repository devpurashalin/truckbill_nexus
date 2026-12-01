<?php

use App\Support\Database\SoftDeleteUniqueIndex;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Extend OwnFleet Bilty & Trip tables for full One Way, Round Trip, and Multi-Point workflows.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vehicles', function (Blueprint $table): void {
            if (! Schema::hasColumn('vehicles', 'default_mileage_km_per_liter')) {
                $table->decimal('default_mileage_km_per_liter', 8, 2)->nullable()->after('capacity_mt');
            }
            if (! Schema::hasColumn('vehicles', 'fuel_tank_capacity_ltr')) {
                $table->decimal('fuel_tank_capacity_ltr', 10, 2)->nullable()->after('default_mileage_km_per_liter');
            }
        });

        Schema::table('lorry_receipts', function (Blueprint $table): void {
            if (! Schema::hasColumn('lorry_receipts', 'trip_id')) {
                // Prefer placing after vehicle_id when present; some MySQL schemas may lag.
                $after = Schema::hasColumn('lorry_receipts', 'vehicle_id')
                    ? 'vehicle_id'
                    : 'branch_id';

                $table->uuid('trip_id')->nullable()->after($after);
                $table->unsignedSmallInteger('trip_sequence_no')->nullable()->after('trip_id');
                $table->string('trip_pickup_code', 16)->nullable()->after('trip_sequence_no');
                $table->string('trip_drop_code', 16)->nullable()->after('trip_pickup_code');

                $table->foreign(['company_id', 'trip_id'], 'lorry_receipts_company_trip_fk')
                    ->references(['company_id', 'id'])
                    ->on('trips')
                    ->restrictOnDelete();
                $table->index(['company_id', 'trip_id'], 'lorry_receipts_company_trip_idx');
            }
        });

        // Backfill existing 1:1 trips onto lorry_receipts.trip_id cleanly.
        // PostgreSQL uses UPDATE … FROM; MySQL uses UPDATE … JOIN.
        if (DB::connection()->getDriverName() === 'pgsql') {
            DB::statement('
                UPDATE lorry_receipts AS lr
                SET trip_id = t.id,
                    trip_sequence_no = COALESCE(lr.trip_sequence_no, 1)
                FROM trips AS t
                WHERE t.lorry_receipt_id = lr.id
                  AND t.company_id = lr.company_id
                  AND t.deleted_at IS NULL
                  AND lr.trip_id IS NULL
            ');
        } else {
            DB::statement('
                UPDATE lorry_receipts AS lr
                INNER JOIN trips AS t
                    ON t.lorry_receipt_id = lr.id
                    AND t.company_id = lr.company_id
                    AND t.deleted_at IS NULL
                SET lr.trip_id = t.id,
                    lr.trip_sequence_no = COALESCE(lr.trip_sequence_no, 1)
                WHERE lr.trip_id IS NULL
            ');
        }

        if (! Schema::hasTable('trip_route_legs')) {
            Schema::create('trip_route_legs', function (Blueprint $table): void {
                $table->uuid('id')->primary();
                $table->uuid('company_id');
                $table->uuid('trip_id');
                $table->unsignedInteger('sequence_no');
                $table->uuid('from_station_id');
                $table->uuid('to_station_id');
                $table->uuid('consignor_party_id')->nullable();
                $table->uuid('consignee_party_id')->nullable();
                $table->date('pickup_date')->nullable();
                $table->boolean('is_return_leg')->default(false);
                $table->boolean('is_empty_leg')->default(false);
                $table->uuid('goods_type_id')->nullable();
                $table->uuid('package_type_id')->nullable();
                $table->string('goods_description', 255)->nullable();
                $table->decimal('package_count', 12, 3)->nullable();
                $table->decimal('actual_weight', 18, 3)->default('0.000');
                $table->decimal('charged_weight', 18, 3)->default('0.000');
                $table->string('freight_rate_type', 32)->nullable();
                $table->string('rate_semantics', 16)->nullable();
                $table->decimal('freight_rate', 14, 4)->default('0.0000');
                $table->decimal('freight_amount', 14, 2)->default('0.00');
                $table->decimal('goods_value', 14, 2)->nullable();
                $table->string('ewaybill_no', 64)->nullable();
                $table->date('ewaybill_expiry')->nullable();
                $table->decimal('distance_km', 10, 1)->nullable();
                $table->decimal('expected_mileage_km_per_liter', 8, 2)->nullable();
                $table->timestamps();
                $table->softDeletes();

                $table->foreign('company_id')->references('id')->on('companies')->restrictOnDelete();
                $table->foreign(['company_id', 'trip_id'], 'trip_route_legs_company_trip_fk')
                    ->references(['company_id', 'id'])
                    ->on('trips')
                    ->restrictOnDelete();
                $table->foreign('from_station_id')->references('id')->on('stations')->restrictOnDelete();
                $table->foreign('to_station_id')->references('id')->on('stations')->restrictOnDelete();
                $table->foreign(['company_id', 'consignor_party_id'], 'trip_route_legs_company_consignor_fk')
                    ->references(['company_id', 'id'])
                    ->on('parties')
                    ->restrictOnDelete();
                $table->foreign(['company_id', 'consignee_party_id'], 'trip_route_legs_company_consignee_fk')
                    ->references(['company_id', 'id'])
                    ->on('parties')
                    ->restrictOnDelete();
                $table->foreign('goods_type_id')->references('id')->on('owner_catalogue_items')->restrictOnDelete();
                $table->foreign('package_type_id')->references('id')->on('owner_catalogue_items')->restrictOnDelete();
                $table->index(['company_id', 'trip_id', 'sequence_no'], 'trip_route_legs_company_trip_seq_idx');
            });

            SoftDeleteUniqueIndex::createActiveUniqueIndex(
                'trip_route_legs',
                'trip_route_legs_trip_seq_active_unique',
                ['trip_id', 'sequence_no'],
            );
        }

        Schema::table('trip_pickups', function (Blueprint $table): void {
            if (! Schema::hasColumn('trip_pickups', 'pickup_code')) {
                $table->string('pickup_code', 16)->nullable()->after('position');
            }
            if (! Schema::hasColumn('trip_pickups', 'goods_type_id')) {
                $table->uuid('goods_type_id')->nullable()->after('consignor_party_id');
                $table->foreign('goods_type_id', 'trip_pickups_goods_type_fk')
                    ->references('id')
                    ->on('owner_catalogue_items')
                    ->restrictOnDelete();
            }
        });

        Schema::table('trip_drops', function (Blueprint $table): void {
            if (! Schema::hasColumn('trip_drops', 'drop_code')) {
                $table->string('drop_code', 16)->nullable()->after('position');
            }
        });

        Schema::table('trip_drop_pickup_allocations', function (Blueprint $table): void {
            if (! Schema::hasColumn('trip_drop_pickup_allocations', 'lorry_receipt_id')) {
                $table->uuid('lorry_receipt_id')->nullable()->after('trip_pickup_id');
                $table->string('pickup_code', 16)->nullable()->after('lorry_receipt_id');
                $table->string('drop_code', 16)->nullable()->after('pickup_code');
                $table->unsignedInteger('drop_sequence_no')->nullable()->after('drop_code');
                $table->uuid('goods_type_id')->nullable()->after('drop_sequence_no');
                $table->uuid('package_type_id')->nullable()->after('goods_type_id');
                $table->string('goods_description', 255)->nullable()->after('package_type_id');
                $table->decimal('actual_weight', 18, 3)->nullable()->after('allocation_weight');
                $table->decimal('charged_weight', 18, 3)->nullable()->after('actual_weight');
                $table->string('freight_rate_type', 32)->nullable()->after('charged_weight');
                $table->string('rate_semantics', 16)->nullable()->after('freight_rate_type');
                $table->date('ewb_expiry')->nullable()->after('ewb_number');

                $table->foreign(['company_id', 'lorry_receipt_id'], 'tdpa_company_lr_fk')
                    ->references(['company_id', 'id'])
                    ->on('lorry_receipts')
                    ->restrictOnDelete();
                $table->foreign('goods_type_id', 'tdpa_goods_type_fk')
                    ->references('id')
                    ->on('owner_catalogue_items')
                    ->restrictOnDelete();
                $table->foreign('package_type_id', 'tdpa_package_type_fk')
                    ->references('id')
                    ->on('owner_catalogue_items')
                    ->restrictOnDelete();
                $table->index(['company_id', 'lorry_receipt_id'], 'tdpa_company_lr_idx');
            }
        });
    }

    public function down(): void
    {
        Schema::table('trip_drop_pickup_allocations', function (Blueprint $table): void {
            if (Schema::hasColumn('trip_drop_pickup_allocations', 'lorry_receipt_id')) {
                $table->dropForeign('tdpa_company_lr_fk');
                $table->dropForeign('tdpa_goods_type_fk');
                $table->dropForeign('tdpa_package_type_fk');
                $table->dropIndex('tdpa_company_lr_idx');
                $table->dropColumn([
                    'lorry_receipt_id',
                    'pickup_code',
                    'drop_code',
                    'drop_sequence_no',
                    'goods_type_id',
                    'package_type_id',
                    'goods_description',
                    'actual_weight',
                    'charged_weight',
                    'freight_rate_type',
                    'rate_semantics',
                    'ewb_expiry',
                ]);
            }
        });

        Schema::table('trip_drops', function (Blueprint $table): void {
            if (Schema::hasColumn('trip_drops', 'drop_code')) {
                $table->dropColumn('drop_code');
            }
        });

        Schema::table('trip_pickups', function (Blueprint $table): void {
            if (Schema::hasColumn('trip_pickups', 'goods_type_id')) {
                $table->dropForeign('trip_pickups_goods_type_fk');
                $table->dropColumn('goods_type_id');
            }
            if (Schema::hasColumn('trip_pickups', 'pickup_code')) {
                $table->dropColumn('pickup_code');
            }
        });

        if (Schema::hasTable('trip_route_legs')) {
            SoftDeleteUniqueIndex::dropIndexIfExists('trip_route_legs', 'trip_route_legs_trip_seq_active_unique');
            Schema::dropIfExists('trip_route_legs');
        }

        Schema::table('lorry_receipts', function (Blueprint $table): void {
            if (Schema::hasColumn('lorry_receipts', 'trip_id')) {
                $table->dropForeign('lorry_receipts_company_trip_fk');
                $table->dropIndex('lorry_receipts_company_trip_idx');
                $table->dropColumn([
                    'trip_id',
                    'trip_sequence_no',
                    'trip_pickup_code',
                    'trip_drop_code',
                ]);
            }
        });

        Schema::table('vehicles', function (Blueprint $table): void {
            $columns = array_values(array_filter([
                'default_mileage_km_per_liter',
                'fuel_tank_capacity_ltr',
            ], fn (string $col): bool => Schema::hasColumn('vehicles', $col)));
            if ($columns !== []) {
                $table->dropColumn($columns);
            }
        });
    }
};
