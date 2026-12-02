<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Company TDS period tracking (Open → Locked → Submitted).
 * Internal submission tracking is not government filing.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('company_tds_periods', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('company_id');
            $table->string('financial_year', 16);
            $table->unsignedSmallInteger('period_year');
            $table->unsignedTinyInteger('period_month');
            $table->date('period_starts_on');
            $table->date('period_ends_on');
            $table->date('locks_on');
            $table->string('status', 32)->default('open');
            $table->decimal('total_deducted', 18, 2)->default(0);
            $table->decimal('total_adjustments', 18, 2)->default(0);
            $table->decimal('tds_payable', 18, 2)->default(0);
            $table->decimal('tds_submitted', 18, 2)->default(0);
            $table->decimal('pending_liability', 18, 2)->default(0);
            $table->date('submission_date')->nullable();
            $table->string('challan_reference', 128)->nullable();
            $table->text('remarks')->nullable();
            $table->timestamp('locked_at')->nullable();
            $table->foreignId('locked_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('submitted_at')->nullable();
            $table->foreignId('submitted_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('company_id')->references('id')->on('companies')->restrictOnDelete();
            $table->unique(['company_id', 'period_year', 'period_month'], 'company_tds_periods_company_ym_unique');
            $table->index(['company_id', 'status'], 'company_tds_periods_company_status_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('company_tds_periods');
    }
};
