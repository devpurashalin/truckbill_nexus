<?php

declare(strict_types=1);

namespace App\Domains\Communications\Enums;

enum CommunicationCreditEntryType: string
{
    case Included = 'included';
    case Purchased = 'purchased';
    case Reserved = 'reserved';
    case Consumed = 'consumed';
    case Released = 'released';
    case Adjustment = 'adjustment';
}
