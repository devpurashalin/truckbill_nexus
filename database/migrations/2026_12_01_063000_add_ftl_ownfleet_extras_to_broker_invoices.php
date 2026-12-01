<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * PO-FTL-OWNFLEET-EXTRAS: particulars mode, invoice-level custom charges and invoice TDS on the
 * unified FTL customer invoice (`broker_invoices`), mirroring OwnFleet trip-invoice semantics.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('broker_invoices', function (Blueprint $table): void {
            $table->string('particulars_mode', 32)->nullable()->after('remark');
            $table->decimal('additional_charges_total', 18, 2)->default(0)->after('taxable_total');
            $table->decimal('invoice_tds_rate_percent', 5, 2)->nullable()->after('customer_tds_amount');
            $table->decimal('tds_basis_freight', 18, 2)->nullable()->after('invoice_tds_rate_percent');
            $table->timestampTz('charges_locked_at')->nullable()->after('tds_basis_freight');
        });

        Schema::create('broker_invoice_charges', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->uuid('company_id');
            $table->uuid('broker_invoice_id');
            $table->string('charge_type', 32);
            $table->string('description', 255);
            $table->decimal('amount', 18, 2);
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('company_id')->references('id')->on('companies')->restrictOnDelete();
            $table->foreign(['company_id', 'broker_invoice_id'], 'bic_company_invoice_fk')
                ->references(['company_id', 'id'])
                ->on('broker_invoices')
                ->restrictOnDelete();
            $table->unique(['company_id', 'id']);
            $table->index(['company_id', 'broker_invoice_id'], 'bic_company_invoice_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('broker_invoice_charges');

        Schema::table('broker_invoices', function (Blueprint $table): void {
            $table->dropColumn([
                'particulars_mode',
                'additional_charges_total',
                'invoice_tds_rate_percent',
                'tds_basis_freight',
                'charges_locked_at',
            ]);
        });
    }
};
