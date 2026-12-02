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

/**
 * @phpstan-type CommunicationProviderResult array{
 *     status: CommunicationDeliveryStatus,
 *     provider_reference: string|null,
 *     response: string|null
 * }
 */
final class CommunicationProviderResult
{
    public function __construct(
        public readonly CommunicationDeliveryStatus $status,
        public readonly ?string $providerReference = null,
        public readonly ?string $response = null,
    ) {}
}
