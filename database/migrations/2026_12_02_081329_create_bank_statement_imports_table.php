<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('bank_statement_imports', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('company_id');
            $table->uuid('branch_id')->nullable();
            $table->uuid('gl_ledger_id');
            $table->string('original_filename', 255);
            $table->string('content_hash', 64);
            $table->unsignedInteger('row_count')->default(0);
            $table->foreignId('imported_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('imported_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('company_id')->references('id')->on('companies')->restrictOnDelete();
            $table->foreign('gl_ledger_id')->references('id')->on('gl_ledgers')->restrictOnDelete();
            $table->unique(['company_id', 'gl_ledger_id', 'content_hash'], 'bank_stmt_import_hash_unique');
            $table->index(['company_id', 'gl_ledger_id']);
        });

        Schema::create('bank_statement_lines', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('company_id');
            $table->uuid('bank_statement_import_id');
            $table->uuid('gl_ledger_id');
            $table->date('txn_date');
            $table->string('value_date', 32)->nullable();
            $table->string('narration', 500)->nullable();
            $table->string('reference', 191)->nullable();
            $table->decimal('debit_amount', 18, 2)->default(0);
            $table->decimal('credit_amount', 18, 2)->default(0);
            $table->decimal('balance_amount', 18, 2)->nullable();
            $table->uuid('matched_voucher_line_id')->nullable();
            $table->string('match_status', 32)->default('unmatched');
            $table->timestamp('matched_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('company_id')->references('id')->on('companies')->restrictOnDelete();
            $table->foreign('bank_statement_import_id')->references('id')->on('bank_statement_imports')->cascadeOnDelete();
            $table->foreign('gl_ledger_id')->references('id')->on('gl_ledgers')->restrictOnDelete();
            $table->foreign('matched_voucher_line_id')->references('id')->on('accounting_voucher_lines')->nullOnDelete();
            $table->index(['company_id', 'gl_ledger_id', 'txn_date']);
            $table->index(['bank_statement_import_id', 'match_status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('bank_statement_lines');
        Schema::dropIfExists('bank_statement_imports');
    }
};
