<?php

namespace App\Domains\Accounting\Enums;

enum CostCentreKind: string
{
    case Company = 'company';
    case Branch = 'branch';
    case Vehicle = 'vehicle';
    case Trip = 'trip';
    case Department = 'department';
    case Project = 'project';
    case Custom = 'custom';

    public function label(): string
    {
        return match ($this) {
            self::Company => 'Company',
            self::Branch => 'Branch',
            self::Vehicle => 'Vehicle',
            self::Trip => 'Trip / Bilty',
            self::Department => 'Department',
            self::Project => 'Project',
            self::Custom => 'Custom',
        };
    }
}
