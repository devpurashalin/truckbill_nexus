<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('company_tally_export_settings', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('target_tally_version', 32)->default('5.0');
            $table->string('tally_company_name', 191)->nullable();
            $table->boolean('include_opening_balances')->default(true);
            $table->json('ledger_mappings')->nullable();
            $table->json('group_mappings')->nullable();
            $table->json('voucher_type_mappings')->nullable();
            $table->json('cost_centre_mappings')->nullable();
            $table->timestamps();
        });

        Schema::create('tally_export_batches', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('company_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('branch_id')->nullable()->constrained()->nullOnDelete();
            $table->string('export_reference', 64);
            $table->foreignId('exported_by_user_id')->constrained('users')->cascadeOnDelete();
            $table->date('from_date')->nullable();
            $table->date('to_date')->nullable();
            $table->string('export_mode', 32);
            $table->string('branch_scope', 32)->default('branch');
            $table->json('master_counts');
            $table->json('voucher_counts');
            $table->json('voucher_identities');
            $table->json('configuration');
            $table->string('file_checksum', 64)->nullable();
            $table->string('storage_path', 512)->nullable();
            $table->timestamp('import_confirmed_at')->nullable();
            $table->foreignId('import_confirmed_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['company_id', 'export_reference']);
            $table->index(['company_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tally_export_batches');
        Schema::dropIfExists('company_tally_export_settings');
    }
};
