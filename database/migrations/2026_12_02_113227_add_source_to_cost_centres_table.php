<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cost_centres', function (Blueprint $table): void {
            $table->string('source_type', 191)->nullable()->after('kind');
            $table->uuid('source_id')->nullable()->after('source_type');

            // NULL source columns stay distinct, so manual centres (both null) do not collide.
            // System centres always set both columns. Works on PostgreSQL and MySQL.
            $table->unique(
                ['company_id', 'source_type', 'source_id'],
                'cost_centres_company_source_unique',
            );
        });
    }

    public function down(): void
    {
        Schema::table('cost_centres', function (Blueprint $table): void {
            $table->dropUnique('cost_centres_company_source_unique');
            $table->dropColumn(['source_type', 'source_id']);
        });
    }
};
