<?php

declare(strict_types=1);

namespace App\Domains\Communications\Contracts;

use App\Domains\Communications\Enums\CommunicationChannel;
use App\Domains\Communications\Enums\CommunicationDeliveryStatus;
use App\Models\CommunicationDeliveryRequest;

interface CommunicationProvider
{
    public function channel(): CommunicationChannel;

    /**
     * @param  array<string, mixed>  $payload
     */
    public function dispatch(CommunicationDeliveryRequest $request, array $payload): CommunicationProviderResult;
}
