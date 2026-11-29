<?php

declare(strict_types=1);

/**
 * Promote or retain PASS ONLY when:
 * 1. Exact legacy scenario ID (inside an executable test title) OR exact normalized test title
 *    matches an executable test block (comments/docblocks/filenames ignored).
 * 2. The matched executable test block contains real executable assertions in source.
 * 3. Actual JUnit execution evidence exists in LEGACY_CERTIFICATION_EXECUTION.json with
 *    assertions > 0 for that exact test file and test case name.
 *
 * Audits BOTH MAPPED_NOT_EXECUTED (promote if verified) AND existing PASS (demote if unsupported).
 *
 * Usage: php scripts/promote-legacy-scenario-pass.php
 */
$root = dirname(__DIR__);
$catalogPath = $root.'/docs/engineering/LEGACY_SCENARIO_CATALOG.json';
$registerPath = $root.'/docs/engineering/LEGACY_SCENARIO_EXECUTION_REGISTER.json';
$executionPath = $root.'/docs/engineering/LEGACY_CERTIFICATION_EXECUTION.json';

/** @var array<string, mixed> $catalog */
$catalog = json_decode((string) file_get_contents($catalogPath), true, 512, JSON_THROW_ON_ERROR);
/** @var array<string, mixed> $register */
$register = json_decode((string) file_get_contents($registerPath), true, 512, JSON_THROW_ON_ERROR);

/** @var array<string, array<string, int>> $verifiedExecuted */
$verifiedExecuted = [];
if (is_file($executionPath)) {
    /** @var array<string, mixed> $execData */
    $execData = json_decode((string) file_get_contents($executionPath), true, 512, JSON_THROW_ON_ERROR);
    if (is_array($execData['verified_passed_tests'] ?? null)) {
        $verifiedExecuted = $execData['verified_passed_tests'];
    }
}

$byId = [];
foreach ($catalog['scenarios'] ?? [] as $scenario) {
    $byId[(string) $scenario['id']] = $scenario;
}

/** @var array<string, list<array{
 *     file: string,
 *     junit_name: string,
 *     slug: string,
 *     explicit_ids: array<string, true>,
 *     has_assertions: bool
 * }>> $parsedCache
 */
$parsedCache = [];

/** @var list<array<string, mixed>> $outcomes */
$outcomes = $register['outcomes'] ?? [];
$promoted = 0;
$retained = 0;
$demoted = 0;

foreach ($outcomes as &$outcome) {
    $status = (string) ($outcome['status'] ?? '');
    if (! in_array($status, ['MAPPED_NOT_EXECUTED', 'PASS'], true)) {
        continue;
    }

    $id = (string) ($outcome['legacy_scenario_id'] ?? '');
    $scenario = $byId[$id] ?? null;
    if ($scenario === null) {
        continue;
    }

    $identifier = (string) $scenario['legacy_identifier'];
    $rawNexus = (string) ($outcome['nexus_test'] ?? '');
    $nexusFiles = resolveMappedFiles($root, $rawNexus);

    $evidence = findVerifiedExecutionMatch(
        $id,
        $identifier,
        $nexusFiles,
        $parsedCache,
        $verifiedExecuted,
    );

    if ($evidence !== null) {
        $cleanNotes = stripPriorPromotionSuffix((string) ($outcome['notes'] ?? ''));
        $outcome['status'] = 'PASS';
        $outcome['notes'] = trim($cleanNotes.' Verified executed: '.$evidence['file'].' :: '.$evidence['junit_name'].' ('.$evidence['assertions'].' assertions).');

        if ($status === 'MAPPED_NOT_EXECUTED') {
            $promoted++;
        } else {
            $retained++;
        }

        continue;
    }

    if ($status === 'PASS') {
        $cleanNotes = stripPriorPromotionSuffix((string) ($outcome['notes'] ?? ''));
        $outcome['status'] = 'MAPPED_NOT_EXECUTED';
        $outcome['notes'] = trim($cleanNotes.' Demoted by certification integrity audit: requires executable test title/assertion + JUnit execution evidence.');
        $demoted++;
    }
}
unset($outcome);

$totals = ['scenarios' => count($outcomes)];
foreach ($outcomes as $row) {
    $s = (string) ($row['status'] ?? 'UNKNOWN');
    $totals[$s] = ($totals[$s] ?? 0) + 1;
}

$register['totals'] = $totals;
$register['outcomes'] = $outcomes;
$register['promoted_at'] = (new DateTimeImmutable)->format(DateTimeInterface::ATOM);

file_put_contents($registerPath, json_encode($register, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)."\n");

echo json_encode([
    'promoted' => $promoted,
    'retained_pass' => $retained,
    'demoted_unsupported_pass' => $demoted,
    'verified_pass_total' => $totals['PASS'] ?? 0,
    'mapped_not_executed' => $totals['MAPPED_NOT_EXECUTED'] ?? 0,
], JSON_PRETTY_PRINT)."\n";

/**
 * @return list<string>
 */
function resolveMappedFiles(string $root, string $rawNexus): array
{
    $files = [];
    foreach (explode(',', $rawNexus) as $entry) {
        $clean = trim(explode(' — ', trim($entry))[0]);
        if ($clean === '') {
            continue;
        }
        $clean = ltrim($clean, '/');
        $path = $root.'/'.$clean;
        if (is_dir($path)) {
            $iterator = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator($path, FilesystemIterator::SKIP_DOTS),
            );
            foreach ($iterator as $file) {
                if ($file->isFile() && str_ends_with($file->getFilename(), 'Test.php')) {
                    $files[] = ltrim(str_replace($root.'/', '', str_replace(DIRECTORY_SEPARATOR, '/', $file->getPathname())), '/');
                }
            }
        } elseif (is_file($path)) {
            $files[] = $clean;
        }
    }

    return array_values(array_unique($files));
}

/**
 * @param  list<string>  $nexusFiles
 * @param  array<string, list<array{file: string, junit_name: string, slug: string, explicit_ids: array<string, true>, has_assertions: bool}>>  $parsedCache
 * @param  array<string, array<string, int>>  $verifiedExecuted
 * @return array{file: string, junit_name: string, assertions: int}|null
 */
function findVerifiedExecutionMatch(
    string $scenarioId,
    string $legacyIdentifier,
    array $nexusFiles,
    array &$parsedCache,
    array $verifiedExecuted,
): ?array {
    $legacySlug = normalizeTestSlug($legacyIdentifier);

    foreach ($nexusFiles as $relFile) {
        if (! isset($parsedCache[$relFile])) {
            $parsedCache[$relFile] = parseExecutableTests($relFile);
        }

        $executedForFile = $verifiedExecuted[$relFile] ?? [];
        if ($executedForFile === []) {
            continue;
        }

        foreach ($parsedCache[$relFile] as $testBlock) {
            if (! $testBlock['has_assertions']) {
                continue;
            }

            $matchedById = isset($testBlock['explicit_ids'][$scenarioId]);
            $matchedByExactSlug = $legacySlug !== '' && $testBlock['slug'] === $legacySlug;

            if (! $matchedById && ! $matchedByExactSlug) {
                continue;
            }

            $assertions = findExecutedAssertionCount($executedForFile, $testBlock['junit_name']);
            if ($assertions !== null && $assertions > 0) {
                return [
                    'file' => $relFile,
                    'junit_name' => $testBlock['junit_name'],
                    'assertions' => $assertions,
                ];
            }
        }
    }

    return null;
}

/**
 * @param  array<string, int>  $executedForFile
 */
function findExecutedAssertionCount(array $executedForFile, string $junitName): ?int
{
    if (isset($executedForFile[$junitName])) {
        return $executedForFile[$junitName];
    }

    // Handle Pest dataset suffixes ("... with data set ...") when parameterized.
    $total = 0;
    $matched = false;
    foreach ($executedForFile as $executedName => $assertions) {
        if (str_starts_with($executedName, $junitName.' with data set ')) {
            $total += $assertions;
            $matched = true;
        }
    }

    return $matched ? $total : null;
}

/**
 * Extract ONLY executable test() / it() / PHPUnit test methods using PHP token_get_all().
 * Discards comments and docblocks completely; verifies real assertions inside each test body.
 *
 * @return list<array{
 *     file: string,
 *     junit_name: string,
 *     slug: string,
 *     explicit_ids: array<string, true>,
 *     has_assertions: bool
 * }>
 */
function parseExecutableTests(string $relFile): array
{
    $abs = dirname(__DIR__).'/'.$relFile;
    if (! is_file($abs)) {
        return [];
    }

    $source = (string) file_get_contents($abs);
    $rawTokens = token_get_all($source);

    /** @var list<array{0: int|string, 1: string}> $tokens */
    $tokens = [];
    foreach ($rawTokens as $tok) {
        if (is_array($tok)) {
            if (in_array($tok[0], [T_COMMENT, T_DOC_COMMENT, T_WHITESPACE], true)) {
                continue;
            }
            $tokens[] = [$tok[0], $tok[1]];
        } else {
            $tokens[] = [$tok, $tok];
        }
    }

    $results = [];
    $count = count($tokens);

    for ($i = 0; $i < $count; $i++) {
        // Pest: test('title', ...) or it('title', ...) at statement boundary
        if ($tokens[$i][0] === T_STRING && in_array(strtolower($tokens[$i][1]), ['test', 'it'], true)) {
            $prevTok = $i > 0 ? $tokens[$i - 1] : [';', ';'];
            $prev = $prevTok[1];
            if ($prevTok[0] !== T_OPEN_TAG && ! in_array($prev, [';', '{', '}', '?>'], true)) {
                continue;
            }
            if (! isset($tokens[$i + 1]) || $tokens[$i + 1][1] !== '(') {
                continue;
            }
            if (! isset($tokens[$i + 2]) || $tokens[$i + 2][0] !== T_CONSTANT_ENCAPSED_STRING) {
                continue;
            }

            $fnKind = strtolower($tokens[$i][1]);
            $title = decodePhpStringLiteral($tokens[$i + 2][1]);
            if ($title === '') {
                continue;
            }

            $endStmt = findStatementEnd($tokens, $i);
            $chainText = '';
            $hasAssertions = bodyHasAssertions($tokens, $i + 3, $endStmt);
            for ($k = $i + 3; $k <= $endStmt; $k++) {
                if ($tokens[$k][0] === T_STRING && in_array(strtolower($tokens[$k][1]), ['skip', 'todo'], true) && $k > $i + 3 && $tokens[$k - 1][1] === '->') {
                    $chainText = 'skip';
                }
            }
            if ($chainText === 'skip') {
                $i = $endStmt;

                continue;
            }

            $junitName = $fnKind === 'it' ? 'it '.$title : $title;
            $results[] = [
                'file' => $relFile,
                'junit_name' => $junitName,
                'slug' => normalizeTestSlug($title),
                'explicit_ids' => expandScenarioIdsFromTitle($title),
                'has_assertions' => $hasAssertions,
            ];

            $i = $endStmt;

            continue;
        }

        // PHPUnit: public function test_...() or #[Test] public function ...()
        if ($tokens[$i][0] === T_FUNCTION && isset($tokens[$i + 1]) && $tokens[$i + 1][0] === T_STRING) {
            $methodName = $tokens[$i + 1][1];
            $isTestMethod = str_starts_with($methodName, 'test_');
            if (! $isTestMethod && hasTestAttributeBefore($tokens, $i)) {
                $isTestMethod = true;
            }
            if (! $isTestMethod) {
                continue;
            }

            $braceStart = $i + 2;
            while ($braceStart < $count && $tokens[$braceStart][1] !== '{' && $tokens[$braceStart][1] !== ';') {
                $braceStart++;
            }
            if ($braceStart >= $count || $tokens[$braceStart][1] !== '{') {
                continue;
            }

            $braceEnd = findMatchingBrace($tokens, $braceStart);
            $results[] = [
                'file' => $relFile,
                'junit_name' => $methodName,
                'slug' => normalizeTestSlug($methodName),
                'explicit_ids' => expandScenarioIdsFromTitle($methodName),
                'has_assertions' => bodyHasAssertions($tokens, $braceStart, $braceEnd),
            ];

            $i = $braceEnd;
        }
    }

    return $results;
}

/**
 * @param  list<array{0: int|string, 1: string}>  $tokens
 */
function hasTestAttributeBefore(array $tokens, int $fnIndex): bool
{
    for ($j = max(0, $fnIndex - 8); $j < $fnIndex; $j++) {
        if ($tokens[$j][0] === T_ATTRIBUTE) {
            for ($k = $j + 1; $k < $fnIndex; $k++) {
                if ($tokens[$k][1] === 'Test') {
                    return true;
                }
            }
        }
    }

    return false;
}

/**
 * @param  list<array{0: int|string, 1: string}>  $tokens
 */
function findStatementEnd(array $tokens, int $start): int
{
    $paren = 0;
    $brace = 0;
    $count = count($tokens);

    for ($k = $start; $k < $count; $k++) {
        $v = $tokens[$k][1];
        if ($v === '(') {
            $paren++;
        } elseif ($v === ')') {
            $paren = max(0, $paren - 1);
        } elseif ($v === '{') {
            $brace++;
        } elseif ($v === '}') {
            $brace = max(0, $brace - 1);
        } elseif ($v === ';' && $paren === 0 && $brace === 0) {
            return $k;
        }
    }

    return $count - 1;
}

/**
 * @param  list<array{0: int|string, 1: string}>  $tokens
 */
function findMatchingBrace(array $tokens, int $openIndex): int
{
    $depth = 0;
    $count = count($tokens);
    for ($k = $openIndex; $k < $count; $k++) {
        if ($tokens[$k][1] === '{') {
            $depth++;
        } elseif ($tokens[$k][1] === '}') {
            $depth--;
            if ($depth === 0) {
                return $k;
            }
        }
    }

    return $count - 1;
}

/**
 * @param  list<array{0: int|string, 1: string}>  $tokens
 */
function bodyHasAssertions(array $tokens, int $start, int $end): bool
{
    for ($k = $start; $k <= $end; $k++) {
        if ($tokens[$k][0] !== T_STRING) {
            continue;
        }
        $sym = $tokens[$k][1];
        if ($sym === 'expect' || str_starts_with($sym, 'assert') || str_starts_with($sym, 'toBe') || $sym === 'toThrow') {
            return true;
        }
    }

    return false;
}

function decodePhpStringLiteral(string $raw): string
{
    if (strlen($raw) < 2) {
        return '';
    }
    $inner = substr($raw, 1, -1);

    return stripcslashes($inner);
}

/**
 * @return array<string, true>
 */
function expandScenarioIdsFromTitle(string $title): array
{
    $ids = [];

    if (preg_match_all('/(LEG-[A-Z]+-)([0-9]{5}(?:\.\.[0-9]{5})?(?:(?:\s*,\s*|\s+)[0-9]{5}(?:\.\.[0-9]{5})?)*)/', $title, $blocks, PREG_SET_ORDER)) {
        foreach ($blocks as $b) {
            $prefix = $b[1];
            $tokens = preg_split('/\s*,\s*|\s+/', trim($b[2])) ?: [];
            foreach ($tokens as $part) {
                if ($part === '') {
                    continue;
                }
                if (str_contains($part, '..')) {
                    [$a, $z] = explode('..', $part, 2);
                    $len = strlen($a);
                    for ($n = (int) $a; $n <= (int) $z; $n++) {
                        $ids[$prefix.str_pad((string) $n, $len, '0', STR_PAD_LEFT)] = true;
                    }
                } else {
                    $ids[$prefix.$part] = true;
                }
            }
        }
    }

    if (preg_match_all('/LEG-[A-Z]+-[0-9]{5}/', $title, $singles)) {
        foreach ($singles[0] as $sid) {
            $ids[$sid] = true;
        }
    }

    return $ids;
}

function normalizeTestSlug(string $value): string
{
    $clean = strtolower($value);
    $clean = preg_replace('/[^a-z0-9]+/', ' ', $clean) ?? '';
    $clean = trim($clean);
    if (str_starts_with($clean, 'test ')) {
        $clean = trim(substr($clean, 5));
    } elseif (str_starts_with($clean, 'it ')) {
        $clean = trim(substr($clean, 3));
    }

    return $clean;
}

function stripPriorPromotionSuffix(string $notes): string
{
    $cleaned = preg_replace('/\s*(?:Promoted:.*|Verified executed:.*|Demoted by certification integrity audit:.*)$/', '', $notes) ?? $notes;

    return trim($cleaned);
}
