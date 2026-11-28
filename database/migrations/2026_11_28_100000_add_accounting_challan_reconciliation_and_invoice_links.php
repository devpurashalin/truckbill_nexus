<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('accounting_vouchers', function (Blueprint $table): void {
            $table->string('challan_bsr_code', 16)->nullable()->after('narration');
            $table->string('challan_serial_no', 32)->nullable()->after('challan_bsr_code');
            $table->date('challan_tender_date')->nullable()->after('challan_serial_no');
            $table->string('challan_head', 16)->nullable()->after('challan_tender_date');
        });

        Schema::table('accounting_voucher_lines', function (Blueprint $table): void {
            $table->date('reconciliation_date')->nullable()->after('narration');
            $table->uuid('broker_invoice_id')->nullable()->after('gl_ledger_id');

            $table->foreign('broker_invoice_id')
                ->references('id')
                ->on('broker_invoices')
                ->nullOnDelete();
            $table->index(['company_id', 'broker_invoice_id'], 'accounting_voucher_lines_company_broker_inv_idx');
        });
    }

    public function down(): void
    {
        Schema::table('accounting_voucher_lines', function (Blueprint $table): void {
            $table->dropForeign(['broker_invoice_id']);
            $table->dropIndex('accounting_voucher_lines_company_broker_inv_idx');
            $table->dropColumn(['broker_invoice_id', 'reconciliation_date']);
        });

        Schema::table('accounting_vouchers', function (Blueprint $table): void {
            $table->dropColumn([
                'challan_bsr_code',
                'challan_serial_no',
                'challan_tender_date',
                'challan_head',
            ]);
        });
    }
};
