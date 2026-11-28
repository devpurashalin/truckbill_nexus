<?php

namespace App\Domains\Consignment\Enums;

enum PartloadChargeType: string
{
    case Fixed = 'fixed';
    case Percentage = 'percentage';

    public function label(): string
    {
        return match ($this) {
            self::Fixed => 'Fixed',
            self::Percentage => 'Percentage (%)',
        };
    }
}
