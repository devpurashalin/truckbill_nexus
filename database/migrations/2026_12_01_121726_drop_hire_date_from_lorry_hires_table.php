<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('lorry_hires', 'hire_date')) {
            Schema::table('lorry_hires', function (Blueprint $table): void {
                $table->dropColumn('hire_date');
            });
        }
    }

    public function down(): void
    {
        if (! Schema::hasColumn('lorry_hires', 'hire_date')) {
            Schema::table('lorry_hires', function (Blueprint $table): void {
                $table->date('hire_date')->nullable()->after('hire_number');
            });
        }
    }
};
