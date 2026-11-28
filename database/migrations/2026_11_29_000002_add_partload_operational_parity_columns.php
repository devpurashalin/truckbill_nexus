<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('companies', function (Blueprint $table): void {
            if (! Schema::hasColumn('companies', 'gst_exemption_limit')) {
                $table->decimal('gst_exemption_limit', 18, 2)->default(0)->after('gst_rate_snapshot');
            }
        });

        Schema::table('branches', function (Blueprint $table): void {
            if (! Schema::hasColumn('branches', 'gst_exemption_limit')) {
                $table->decimal('gst_exemption_limit', 18, 2)->nullable()->after('gst_rate_snapshot');
            }
            if (! Schema::hasColumn('branches', 'bilty_print_config')) {
                $table->json('bilty_print_config')->nullable()->after('gst_exemption_limit');
            }
        });

        Schema::table('parties', function (Blueprint $table): void {
            if (! Schema::hasColumn('parties', 'default_bilty_charge')) {
                $table->decimal('default_bilty_charge', 18, 2)->nullable()->after('bank_beneficiary_id');
                $table->string('default_bilty_charge_type', 16)->default('fixed')->after('default_bilty_charge');
                $table->decimal('default_surcharge', 18, 2)->nullable()->after('default_bilty_charge_type');
                $table->string('default_surcharge_type', 16)->default('fixed')->after('default_surcharge');
                $table->decimal('default_handling_charge', 18, 2)->nullable()->after('default_surcharge_type');
                $table->string('default_handling_charge_type', 16)->default('fixed')->after('default_handling_charge');
            }
        });

        Schema::table('lorry_receipts', function (Blueprint $table): void {
            if (! Schema::hasColumn('lorry_receipts', 'gst_liability_by')) {
                $table->string('gst_liability_by', 32)->nullable()->after('freight_payment_term');
                $table->decimal('less_advance_received', 18, 2)->default(0)->after('gst_liability_by');
                $table->string('advance_payment_mode', 16)->nullable()->after('less_advance_received');
            }
        });

        Schema::table('partload_delivery_receipts', function (Blueprint $table): void {
            if (! Schema::hasColumn('partload_delivery_receipts', 'haste')) {
                $table->string('haste', 255)->nullable()->after('consignee_party_id');
                $table->string('gst_on', 32)->default('total_charge')->after('other_charge');
                $table->decimal('gst_rate', 8, 4)->default(0)->after('gst_on');
                $table->string('gst_pay_by', 32)->default('Consignee')->after('gst_amount');
                $table->text('edit_remark')->nullable()->after('remark');
                $table->text('delete_remark')->nullable()->after('edit_remark');
            }
        });
    }

    public function down(): void
    {
        Schema::table('partload_delivery_receipts', function (Blueprint $table): void {
            $cols = array_values(array_filter([
                'haste',
                'gst_on',
                'gst_rate',
                'gst_pay_by',
                'edit_remark',
                'delete_remark',
            ], fn (string $c): bool => Schema::hasColumn('partload_delivery_receipts', $c)));

            if ($cols !== []) {
                $table->dropColumn($cols);
            }
        });

        Schema::table('lorry_receipts', function (Blueprint $table): void {
            $cols = array_values(array_filter([
                'gst_liability_by',
                'less_advance_received',
                'advance_payment_mode',
            ], fn (string $c): bool => Schema::hasColumn('lorry_receipts', $c)));

            if ($cols !== []) {
                $table->dropColumn($cols);
            }
        });

        Schema::table('parties', function (Blueprint $table): void {
            $cols = array_values(array_filter([
                'default_bilty_charge',
                'default_bilty_charge_type',
                'default_surcharge',
                'default_surcharge_type',
                'default_handling_charge',
                'default_handling_charge_type',
            ], fn (string $c): bool => Schema::hasColumn('parties', $c)));

            if ($cols !== []) {
                $table->dropColumn($cols);
            }
        });

        Schema::table('branches', function (Blueprint $table): void {
            $cols = array_values(array_filter([
                'gst_exemption_limit',
                'bilty_print_config',
            ], fn (string $c): bool => Schema::hasColumn('branches', $c)));

            if ($cols !== []) {
                $table->dropColumn($cols);
            }
        });

        Schema::table('companies', function (Blueprint $table): void {
            if (Schema::hasColumn('companies', 'gst_exemption_limit')) {
                $table->dropColumn('gst_exemption_limit');
            }
        });
    }
};
