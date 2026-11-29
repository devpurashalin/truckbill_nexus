<?php

declare(strict_types=1);

/**
 * Run Nexus tests for a certification stage and record per-test JUnit execution evidence.
 *
 * Usage: DB_CONNECTION=mysql DB_DATABASE=nexus_mysql_test php scripts/run-legacy-certification-batch.php 3-broker
 *        php scripts/run-legacy-certification-batch.php all
 *        php scripts/run-legacy-certification-batch.php mapped
 */
$stage = $argv[1] ?? 'all';
$root = dirname(__DIR__);
$mapPath = $root.'/docs/engineering/LEGACY_NEXUS_SCENARIO_MAP.json';
$outPath = $root.'/docs/engineering/LEGACY_CERTIFICATION_EXECUTION.json';

if (! is_file($mapPath)) {
    fwrite(STDERR, "Missing {$mapPath}\n");
    exit(1);
}

/** @var array<string, mixed> $map */
$map = json_decode((string) file_get_contents($mapPath), true, 512, JSON_THROW_ON_ERROR);
$batches = $map['module_nexus_batches'] ?? [];

$targets = [];
if ($stage === 'all') {
    foreach ($batches as $paths) {
        $targets = array_merge($targets, $paths);
    }
} elseif ($stage === 'mapped') {
    foreach ($map['mappings'] ?? [] as $mapping) {
        foreach ($mapping['nexus_tests'] ?? [] as $mappedPath) {
            $targets[] = (string) $mappedPath;
        }
    }
} elseif (isset($batches[$stage])) {
    $targets = $batches[$stage];
} elseif (is_file($root.'/'.ltrim($stage, '/')) || is_dir($root.'/'.ltrim($stage, '/'))) {
    $targets = array_slice($argv, 1);
} else {
    fwrite(STDERR, "Unknown stage: {$stage}\n");
    exit(1);
}

$expanded = [];
foreach ($targets as $path) {
    $clean = trim(explode(' — ', (string) $path)[0]);
    if ($clean === '') {
        continue;
    }
    $absolute = $root.'/'.ltrim($clean, '/');
    if (is_dir($absolute)) {
        $iterator = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($absolute, FilesystemIterator::SKIP_DOTS),
        );
        foreach ($iterator as $file) {
            if ($file->isFile() && str_ends_with($file->getFilename(), 'Test.php')) {
                $expanded[] = str_replace($root.'/', '', str_replace(DIRECTORY_SEPARATOR, '/', $file->getPathname()));
            }
        }
    } elseif (is_file($absolute)) {
        $expanded[] = ltrim($clean, '/');
    }
}

$expanded = array_values(array_unique($expanded));
sort($expanded);

if ($expanded === []) {
    fwrite(STDERR, "No Nexus test files resolved for stage: {$stage}\n");
    exit(1);
}

$junitPath = sys_get_temp_dir().'/nexus-cert-junit-'.getmypid().'.xml';
@unlink($junitPath);

$args = array_merge(['php', 'vendor/bin/pest', '--log-junit='.$junitPath], $expanded);
$cmd = implode(' ', array_map('escapeshellarg', $args));
$descriptorSpec = [
    0 => ['pipe', 'r'],
    1 => ['pipe', 'w'],
    2 => ['pipe', 'w'],
];

$start = microtime(true);
$process = proc_open($cmd, $descriptorSpec, $pipes, $root);
if (! is_resource($process)) {
    fwrite(STDERR, "Failed to start pest\n");
    exit(1);
}

fclose($pipes[0]);
$stdout = stream_get_contents($pipes[1]);
fclose($pipes[1]);
$stderr = stream_get_contents($pipes[2]);
fclose($pipes[2]);
$exit = proc_close($process);
$durationMs = (int) round((microtime(true) - $start) * 1000);

$summary = json_decode((string) $stdout, true);
if (! is_array($summary) && preg_match('/"tool":"pest".*"result":"(\w+)".*"tests":(\d+).*"passed":(\d+)/', (string) $stdout, $m)) {
    $summary = [
        'result' => $m[1],
        'tests' => (int) $m[2],
        'passed' => (int) $m[3],
    ];
}

/** @var array<string, array<string, int>> $passedByFile */
$passedByFile = [];
/** @var array<string, bool> $failedFiles */
$failedFiles = [];
$passedTestCount = 0;

if (is_file($junitPath)) {
    $xml = @simplexml_load_file($junitPath);
    if ($xml instanceof SimpleXMLElement) {
        $cases = $xml->xpath('//testcase') ?: [];
        foreach ($cases as $tc) {
            $rawFile = (string) ($tc['file'] ?? '');
            $relFile = ltrim(str_replace($root.'/', '', explode('::', str_replace(DIRECTORY_SEPARATOR, '/', $rawFile))[0]), '/');
            $name = (string) ($tc['name'] ?? '');
            $assertions = (int) ($tc['assertions'] ?? 0);
            $hasFailure = isset($tc->failure) || isset($tc->error) || isset($tc->skipped);

            if ($relFile === '' || $name === '') {
                continue;
            }

            if ($hasFailure) {
                $failedFiles[$relFile] = true;

                continue;
            }

            if ($assertions > 0) {
                $passedByFile[$relFile][$name] = $assertions;
                $passedTestCount++;
            }
        }
    }
    @unlink($junitPath);
}

$record = is_file($outPath)
    ? json_decode((string) file_get_contents($outPath), true, 512, JSON_THROW_ON_ERROR)
    : ['runs' => [], 'verified_passed_tests' => []];

/** @var array<string, array<string, int>> $verified */
$verified = is_array($record['verified_passed_tests'] ?? null) ? $record['verified_passed_tests'] : [];

foreach ($expanded as $executedFile) {
    if ($exit !== 0 || isset($failedFiles[$executedFile]) || ! isset($passedByFile[$executedFile])) {
        unset($verified[$executedFile]);
    } else {
        $verified[$executedFile] = $passedByFile[$executedFile];
    }
}
ksort($verified);

$head = trim((string) shell_exec('git rev-parse HEAD 2>/dev/null'));
$record['updated_at'] = (new DateTimeImmutable)->format(DateTimeInterface::ATOM);
$record['nexus_head'] = $head;
$record['verified_passed_tests'] = $verified;
$record['runs'][] = [
    'stage' => $stage,
    'exit_code' => $exit,
    'duration_ms' => $durationMs,
    'nexus_files' => $expanded,
    'pest_summary' => $summary,
    'verified_passed_test_cases' => $passedTestCount,
    'stderr_tail' => substr((string) $stderr, -2000),
];

file_put_contents($outPath, json_encode($record, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)."\n");

echo json_encode([
    'stage' => $stage,
    'exit_code' => $exit,
    'files' => count($expanded),
    'verified_passed_test_cases' => $passedTestCount,
    'summary' => $summary,
], JSON_PRETTY_PRINT)."\n";

exit($exit === 0 ? 0 : 1);
