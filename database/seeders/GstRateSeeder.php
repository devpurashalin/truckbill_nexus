<?php

namespace Database\Seeders;

use App\Models\GstRate;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Central GST Rate Master — standard India GST slabs.
 * Idempotent on (rate_percent, version). No synthetic code/name values.
 */
class GstRateSeeder extends Seeder
{
    /**
     * @var list<string>
     */
    private const RATE_PERCENTS = [
        '0.000',
        '5.000',
        '12.000',
        '18.000',
        '28.000',
    ];

    public function run(): void
    {
        $now = now();
        $effectiveFrom = '2017-07-01';
        $existing = GstRate::query()
            ->where('version', 1)
            ->whereIn('rate_percent', self::RATE_PERCENTS)
            ->pluck('rate_percent')
            ->map(static fn (mixed $rate): string => number_format((float) $rate, 3, '.', ''))
            ->flip()
            ->all();

        $inserts = [];
        foreach (self::RATE_PERCENTS as $ratePercent) {
            if (isset($existing[$ratePercent])) {
                continue;
            }

            $inserts[] = [
                'id' => (string) Str::uuid(),
                'rate_percent' => $ratePercent,
                'version' => 1,
                'effective_from' => $effectiveFrom,
                'effective_to' => null,
                'is_active' => true,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        if ($inserts !== []) {
            DB::table('gst_rates')->insert($inserts);
        }
    }
}
