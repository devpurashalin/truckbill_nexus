<?php

namespace App\Domains\Master\Party\Enums;

/**
 * Classification of a Driver Master record. A single unified Driver Master serves every module.
 */
enum DriverType: string
{
    case Permanent = 'permanent';
    case Temporary = 'temporary';

    public function label(): string
    {
        return match ($this) {
            self::Permanent => 'Permanent',
            self::Temporary => 'Temporary',
        };
    }
}
