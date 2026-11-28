<?php

use App\Support\Database\SoftDeleteUniqueIndex;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('subscription_promo_codes', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('code', 64);
            $table->string('discount_type', 24);
            $table->decimal('discount_value', 12, 2)->default('0.00');
            $table->unsignedInteger('extra_months')->default(0);
            $table->json('applicable_modules');
            $table->date('starts_on');
            $table->date('ends_on')->nullable();
            $table->unsignedInteger('max_uses')->nullable();
            $table->unsignedInteger('uses_count')->default(0);
            $table->boolean('is_active')->default(true);
            $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['is_active', 'starts_on', 'ends_on'], 'subscription_promo_codes_validity_idx');
        });

        SoftDeleteUniqueIndex::createActiveUniqueIndex(
            table: 'subscription_promo_codes',
            indexName: 'subscription_promo_codes_code_active_unique',
            columns: ['code'],
        );
    }

    public function down(): void
    {
        SoftDeleteUniqueIndex::dropIndexIfExists(
            table: 'subscription_promo_codes',
            indexName: 'subscription_promo_codes_code_active_unique',
        );
        Schema::dropIfExists('subscription_promo_codes');
    }
};
