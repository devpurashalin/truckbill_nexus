<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('broker_invoices', function (Blueprint $table): void {
            $table->json('custom_invoice_details')->nullable()->after('custom_invoice_type');
            $table->text('remark')->nullable()->after('custom_invoice_details');
        });
    }

    public function down(): void
    {
        Schema::table('broker_invoices', function (Blueprint $table): void {
            $table->dropColumn(['custom_invoice_details', 'remark']);
        });
    }
};
