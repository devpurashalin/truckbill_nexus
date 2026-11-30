<?php

namespace App\Domains\Master\Party\Enums;

enum PartyRoleType: string
{
    case Customer = 'customer';
    case Consignor = 'consignor';
    case Consignee = 'consignee';
    case Transporter = 'transporter';
    case TruckOwner = 'truck_owner';
    case Driver = 'driver';
    case GeneralVendor = 'general_vendor';
    case PumpVendor = 'pump_vendor';

    public function label(): string
    {
        return match ($this) {
            self::Customer => 'Customer',
            self::Consignor => 'Consignor',
            self::Consignee => 'Consignee',
            self::Transporter => 'Transporter',
            self::TruckOwner => 'Truck Owner',
            self::Driver => 'Driver',
            self::GeneralVendor => 'General vendor',
            self::PumpVendor => 'Pump vendor',
        };
    }

    /**
     * Truck Owner and Transporter are independent roles with identical tax, TDS, bank and Book Balance
     * functionality. Shared financial logic addresses both through this family.
     *
     * @return list<self>
     */
    public static function payableFamily(): array
    {
        return [self::Transporter, self::TruckOwner];
    }

    /**
     * @return list<string>
     */
    public static function payableFamilyValues(): array
    {
        return array_map(static fn (self $role): string => $role->value, self::payableFamily());
    }

    public function isPayableFamily(): bool
    {
        return in_array($this, self::payableFamily(), true);
    }
}
