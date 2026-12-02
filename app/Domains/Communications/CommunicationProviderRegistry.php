<?php

declare(strict_types=1);

namespace App\Domains\Communications;

use App\Domains\Communications\Contracts\CommunicationProvider;
use App\Domains\Communications\Enums\CommunicationChannel;
use App\Domains\Communications\Providers\EmailCommunicationProvider;
use App\Domains\Communications\Providers\SandboxSmsCommunicationProvider;
use App\Domains\Communications\Providers\SandboxWhatsAppCommunicationProvider;
use InvalidArgumentException;

final class CommunicationProviderRegistry
{
    /**
     * @var array<string, CommunicationProvider>
     */
    private array $providers;

    public function __construct()
    {
        $this->providers = [
            CommunicationChannel::Email->value => new EmailCommunicationProvider,
            CommunicationChannel::Sms->value => new SandboxSmsCommunicationProvider,
            CommunicationChannel::WhatsApp->value => new SandboxWhatsAppCommunicationProvider,
        ];
    }

    public function forChannel(CommunicationChannel|string $channel): CommunicationProvider
    {
        $key = $channel instanceof CommunicationChannel ? $channel->value : $channel;

        if (! isset($this->providers[$key])) {
            throw new InvalidArgumentException('Unknown communication channel: '.$key);
        }

        return $this->providers[$key];
    }
}
