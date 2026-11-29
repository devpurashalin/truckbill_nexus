<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('linked_bilty_group_payments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('company_id');
            $table->uuid('branch_id');
            $table->uuid('linked_bilty_group_id');
            $table->date('payment_date');
            $table->string('payment_type', 32);
            $table->string('payment_mode', 32);
            $table->uuid('bank_cash_account_id')->nullable();
            $table->string('pump_reference', 128)->nullable();
            $table->decimal('amount', 18, 2);
            $table->decimal('offset_amount', 18, 2)->default(0);
            $table->json('allocation_lines');
            $table->text('remark')->nullable();
            $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->foreign('company_id')->references('id')->on('companies')->restrictOnDelete();
            $table->foreign(['company_id', 'branch_id'], 'lb_group_payments_company_branch_fk')
                ->references(['company_id', 'id'])
                ->on('branches')
                ->restrictOnDelete();
            $table->foreign(['company_id', 'linked_bilty_group_id'], 'lb_group_payments_company_group_fk')
                ->references(['company_id', 'id'])
                ->on('linked_bilty_groups')
                ->restrictOnDelete();
            $table->unique(['company_id', 'id']);
            $table->index(['company_id', 'linked_bilty_group_id'], 'lb_group_payments_company_group_idx');
        });

        Schema::table('transporter_vouchers', function (Blueprint $table) {
            $table->uuid('linked_bilty_group_payment_id')->nullable()->after('linked_bilty_group_id');

            $table->foreign(['company_id', 'linked_bilty_group_payment_id'], 'trans_vouchers_company_group_payment_fk')
                ->references(['company_id', 'id'])
                ->on('linked_bilty_group_payments')
                ->restrictOnDelete();
        });

        Schema::table('linked_bilty_groups', function (Blueprint $table) {
            $table->string('creation_idempotency_key', 128)->nullable()->after('remarks');

            $table->unique(['company_id', 'creation_idempotency_key'], 'linked_bilty_groups_company_creation_key_unique');
        });
    }

    public function down(): void
    {
        Schema::table('linked_bilty_groups', function (Blueprint $table) {
            $table->dropUnique('linked_bilty_groups_company_creation_key_unique');
            $table->dropColumn('creation_idempotency_key');
        });

        Schema::table('transporter_vouchers', function (Blueprint $table) {
            $table->dropForeign('trans_vouchers_company_group_payment_fk');
            $table->dropColumn('linked_bilty_group_payment_id');
        });

        Schema::dropIfExists('linked_bilty_group_payments');
    }
};
