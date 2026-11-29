<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Stable insertion-order tie-breaker for lead activities that share a
 * second-precision created_at. Existing rows are numbered in (created_at, id) order.
 */
return new class extends Migration
{
    private const TABLE = 'crm_lead_activities';

    private const PG_SEQUENCE = 'crm_lead_activities_sequence_seq';

    private const UNIQUE_INDEX = 'crm_lead_activities_sequence_unique';

    public function up(): void
    {
        if (Schema::hasColumn(self::TABLE, 'sequence')) {
            return;
        }

        $backfill = 'SELECT id, ROW_NUMBER() OVER (ORDER BY created_at, id) AS rn FROM '.self::TABLE;

        if (DB::connection()->getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE '.self::TABLE.' ADD COLUMN sequence BIGINT');
            DB::statement('CREATE SEQUENCE '.self::PG_SEQUENCE.' OWNED BY '.self::TABLE.'.sequence');
            DB::statement('UPDATE '.self::TABLE.' AS a SET sequence = o.rn FROM ('.$backfill.') AS o WHERE a.id = o.id');
            DB::statement(
                "SELECT setval('".self::PG_SEQUENCE."', COALESCE((SELECT MAX(sequence) FROM ".self::TABLE.'), 0) + 1, false)'
            );
            DB::statement(
                'ALTER TABLE '.self::TABLE
                ." ALTER COLUMN sequence SET DEFAULT nextval('".self::PG_SEQUENCE."'),"
                .' ALTER COLUMN sequence SET NOT NULL'
            );
            DB::statement('CREATE UNIQUE INDEX '.self::UNIQUE_INDEX.' ON '.self::TABLE.' (sequence)');

            return;
        }

        DB::statement('ALTER TABLE '.self::TABLE.' ADD COLUMN sequence BIGINT UNSIGNED NULL');
        DB::statement('UPDATE '.self::TABLE.' AS a JOIN ('.$backfill.') AS o ON a.id = o.id SET a.sequence = o.rn');
        DB::statement(
            'ALTER TABLE '.self::TABLE
            .' MODIFY sequence BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,'
            .' ADD UNIQUE INDEX '.self::UNIQUE_INDEX.' (sequence)'
        );
    }

    public function down(): void
    {
        if (! Schema::hasColumn(self::TABLE, 'sequence')) {
            return;
        }

        if (DB::connection()->getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE '.self::TABLE.' DROP COLUMN sequence');

            return;
        }

        DB::statement('ALTER TABLE '.self::TABLE.' DROP INDEX '.self::UNIQUE_INDEX.', DROP COLUMN sequence');
    }
};
