<?php

use App\Support\Database\SoftDeleteUniqueIndex;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Memo / POD assignment is independent of delivery, so the memo keeps its own date,
 * and a Bilty has at most one live delivery record.
 */
return new class extends Migration
{
    private const ACTIVE_LR_INDEX = 'broker_deliveries_company_lr_active_unique';

    public function up(): void
    {
        Schema::table('broker_deliveries', function (Blueprint $table) {
            $table->date('memo_date')->nullable()->after('memo_number');
        });

        DB::table('broker_deliveries')
            ->whereNotNull('memo_number')
            ->whereNull('memo_date')
            ->update(['memo_date' => DB::raw('delivery_date')]);

        SoftDeleteUniqueIndex::createActiveUniqueIndex(
            'broker_deliveries',
            self::ACTIVE_LR_INDEX,
            ['company_id', 'lorry_receipt_id'],
        );
    }

    public function down(): void
    {
        SoftDeleteUniqueIndex::dropIndexIfExists('broker_deliveries', self::ACTIVE_LR_INDEX);

        Schema::table('broker_deliveries', function (Blueprint $table) {
            $table->dropColumn('memo_date');
        });
    }
};
