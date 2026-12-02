<?php

declare(strict_types=1);

namespace App\Domains\Accounting\Tally;

final class TallySpreadsheetSanitizer
{
    public static function cellString(string $value): string
    {
        $trimmed = trim($value);
        if ($trimmed === '') {
            return '';
        }

        $first = $trimmed[0];
        if (in_array($first, ['=', '+', '-', '@'], true)) {
            return "'".$trimmed;
        }

        return $trimmed;
    }

    public static function money(?string $amount): float
    {
        if ($amount === null || $amount === '') {
            return 0.0;
        }

        return round((float) $amount, 2);
    }
}
