<?php

namespace Tests\Support;

use Database\Seeders\IndiaGeographySeeder;
use Database\Seeders\RbacSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Database\Seeder;

/**
 * Baseline reference data seeded once per test worker database on migrate:fresh.
 *
 * Lives in tests/Support/ rather than database/seeders/ so production seeder inventory
 * assertions remain exact while avoiding per-test re-seeding inside transactions.
 */
class TestReferenceBaselineSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            IndiaGeographySeeder::class,
            RbacSeeder::class,
            SubscriptionCatalogueSeeder::class,
        ]);
    }
}
