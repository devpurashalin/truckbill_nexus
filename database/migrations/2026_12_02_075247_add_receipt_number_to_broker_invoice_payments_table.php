<?php

use App\Support\Database\SoftDeleteUniqueIndex;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('broker_invoice_payments', function (Blueprint $table) {
            $table->string('receipt_number', 64)->nullable()->after('broker_invoice_id');
        });

        SoftDeleteUniqueIndex::createActiveUniqueIndex(
            'broker_invoice_payments',
            'broker_invoice_payments_company_receipt_number_active_unique',
            ['company_id', 'receipt_number'],
            'receipt_number IS NOT NULL',
        );
    }

    public function down(): void
    {
        SoftDeleteUniqueIndex::dropIndexIfExists(
            'broker_invoice_payments',
            'broker_invoice_payments_company_receipt_number_active_unique',
        );

        Schema::table('broker_invoice_payments', function (Blueprint $table) {
            $table->dropColumn('receipt_number');
        });
    }
};
