<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cost_centres', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('company_id');
            $table->uuid('parent_id')->nullable();
            $table->string('name', 191);
            $table->string('code', 64)->nullable();
            $table->string('kind', 32)->default('custom');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('company_id')->references('id')->on('companies')->restrictOnDelete();
            $table->unique(['company_id', 'name'], 'cost_centres_company_name_unique');
            $table->index(['company_id', 'kind', 'is_active']);
            $table->index('parent_id');
        });

        Schema::table('cost_centres', function (Blueprint $table) {
            $table->foreign('parent_id')->references('id')->on('cost_centres')->nullOnDelete();
        });

        Schema::table('accounting_voucher_lines', function (Blueprint $table) {
            $table->uuid('cost_centre_id')->nullable()->after('branch_id');
            $table->foreign('cost_centre_id')->references('id')->on('cost_centres')->nullOnDelete();
            $table->index(['company_id', 'cost_centre_id']);
        });
    }

    public function down(): void
    {
        Schema::table('accounting_voucher_lines', function (Blueprint $table) {
            $table->dropForeign(['cost_centre_id']);
            $table->dropIndex(['company_id', 'cost_centre_id']);
            $table->dropColumn('cost_centre_id');
        });

        Schema::table('cost_centres', function (Blueprint $table) {
            $table->dropForeign(['parent_id']);
        });

        Schema::dropIfExists('cost_centres');
    }
};
