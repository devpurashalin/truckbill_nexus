<?php

namespace Tests;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Foundation\Testing\WithCachedConfig;
use Illuminate\Foundation\Testing\WithCachedRoutes;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\ParallelTesting;
use Laravel\Fortify\Features;
use Tests\Support\TestReferenceBaselineSeeder;

abstract class TestCase extends BaseTestCase
{
    use RefreshDatabase {
        refreshDatabase as protected performRefreshDatabase;
    }
    use WithCachedConfig;
    use WithCachedRoutes;

    /**
     * Seed reference masters (geography, RBAC, subscription catalogue) once with
     * migrate:fresh outside per-test transactions.
     *
     * @var bool
     */
    protected $seed = true;

    /**
     * @var class-string
     */
    protected $seeder = TestReferenceBaselineSeeder::class;

    public function createApplication()
    {
        $app = parent::createApplication();

        $token = ParallelTesting::token();
        if (is_string($token) && $token !== '') {
            $base = storage_path('framework/testing/w'.$token);
            foreach ([
                $base.'/cache/data',
                $base.'/cache/locks',
                $base.'/sessions',
                $base.'/app/private/files',
                $base.'/app/public',
                $base.'/tmp',
            ] as $dir) {
                File::ensureDirectoryExists($dir);
            }

            $config = $app->make('config');
            $redisPrefix = (string) $config->get('database.redis.options.prefix', 'nexus-database-');
            if (! str_ends_with($redisPrefix, 'w'.$token.'_')) {
                $redisPrefix .= 'w'.$token.'_';
            }

            $config->set([
                'cache.prefix' => 'nexus_test_w'.$token.'_',
                'database.redis.options.prefix' => $redisPrefix,
                'cache.stores.file.path' => $base.'/cache/data',
                'cache.stores.file.lock_path' => $base.'/cache/locks',
                'session.files' => $base.'/sessions',
                'filesystems.disks.local.root' => $base.'/app/private',
                'filesystems.disks.private_files.root' => $base.'/app/private/files',
                'filesystems.disks.public.root' => $base.'/app/public',
            ]);
        }

        return $app;
    }

    public function refreshDatabase(): void
    {
        if (in_array('no-db', $this->groups(), true)) {
            return;
        }

        $this->performRefreshDatabase();
    }

    /**
     * Reset PostgreSQL schema cleanly before migrating using small autocommit table
     * batches so parallel workers never overflow max_locks_per_transaction.
     */
    protected function migrateDatabases(): void
    {
        $connectionName = (string) config('database.default');

        if (config("database.connections.{$connectionName}.driver") === 'pgsql') {
            $connection = DB::connection($connectionName);
            $schema = (string) (config("database.connections.{$connectionName}.search_path") ?: 'public');
            $tables = $connection->getSchemaBuilder()->getTables($schema);

            if ($tables !== []) {
                $qualifiedNames = array_map(
                    static fn (array $table): string => '"'.str_replace('"', '""', $table['schema'] ?? $schema).'"."'.str_replace('"', '""', $table['name']).'"',
                    $tables,
                );

                foreach (array_chunk($qualifiedNames, 10) as $chunk) {
                    $connection->unprepared('DROP TABLE IF EXISTS '.implode(', ', $chunk).' CASCADE');
                }
            }

            $this->artisan('migrate', ['--force' => true, '--no-interaction' => true]);

            $seeder = $this->seeder();
            if ($seeder) {
                $this->artisan('db:seed', ['--class' => $seeder, '--force' => true, '--no-interaction' => true]);
            } elseif ($this->shouldSeed()) {
                $this->artisan('db:seed', ['--force' => true, '--no-interaction' => true]);
            }

            return;
        }

        $this->artisan('migrate:fresh', $this->migrateFreshUsing());
    }

    protected function skipUnlessFortifyHas(string $feature, ?string $message = null): void
    {
        if (! Features::enabled($feature)) {
            $this->markTestSkipped($message ?? "Fortify feature [{$feature}] is not enabled.");
        }
    }
}
