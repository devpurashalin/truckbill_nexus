<?php

namespace App\Domains\Tds\Enums;

enum TdsPeriodStatus: string
{
    case Open = 'open';
    case Locked = 'locked';
    case Submitted = 'submitted';

    public function label(): string
    {
        return match ($this) {
            self::Open => 'Open',
            self::Locked => 'Locked',
            self::Submitted => 'Submitted',
        };
    }
}
