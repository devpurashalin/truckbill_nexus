<?php

declare(strict_types=1);

namespace App\Domains\Communications\Enums;

enum CommunicationDeliveryStatus: string
{
    case Pending = 'pending';
    case Queued = 'queued';
    case Processing = 'processing';
    case Accepted = 'accepted';
    case Sent = 'sent';
    case Delivered = 'delivered';
    case Read = 'read';
    case Failed = 'failed';
    case Cancelled = 'cancelled';
    case ReconciliationRequired = 'reconciliation_required';

    public function isTerminal(): bool
    {
        return match ($this) {
            self::Delivered, self::Read, self::Failed, self::Cancelled => true,
            default => false,
        };
    }
}
