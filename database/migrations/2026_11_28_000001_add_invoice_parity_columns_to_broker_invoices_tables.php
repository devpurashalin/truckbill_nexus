<?php

use App\Support\Database\SoftDeleteUniqueIndex;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('broker_invoices', function (Blueprint $table) {
            $table->string('manual_invoice_number', 64)->nullable()->after('invoice_number');
            $table->date('due_date')->nullable()->after('invoice_date');
            $table->string('custom_invoice_type', 64)->nullable()->after('payment_status');
        });

        SoftDeleteUniqueIndex::createActiveUniqueIndex(
            'broker_invoices',
            'broker_invoices_company_manual_number_active_unique',
            ['company_id', 'manual_invoice_number'],
            'manual_invoice_number IS NOT NULL',
        );

        Schema::table('broker_invoice_payments', function (Blueprint $table) {
            $table->string('deduction_reason', 255)->nullable()->after('deduction_amount');
        });
    }

    public function down(): void
    {
        Schema::table('broker_invoice_payments', function (Blueprint $table) {
            $table->dropColumn('deduction_reason');
        });

        SoftDeleteUniqueIndex::dropIndexIfExists(
            'broker_invoices',
            'broker_invoices_company_manual_number_active_unique',
        );

        Schema::table('broker_invoices', function (Blueprint $table) {
            $table->dropColumn(['manual_invoice_number', 'due_date', 'custom_invoice_type']);
        });
    }
};
