<?php

declare(strict_types=1);

namespace App\Domains\Communications\Enums;

enum CommunicationChannel: string
{
    case InApp = 'in_app';
    case Email = 'email';
    case Sms = 'sms';
    case WhatsApp = 'whatsapp';

    public function isChargeable(): bool
    {
        return match ($this) {
            self::InApp => false,
            self::Email, self::Sms, self::WhatsApp => true,
        };
    }
}
