<?php

declare(strict_types=1);

use App\Domains\Communications\CommunicationConsentException;
use App\Domains\Communications\CommunicationDispatchService;
use App\Domains\Communications\Enums\CommunicationChannel;
use App\Models\Company;
use Database\Seeders\CommunicationFoundationSeeder;

test('chargeable dispatch is blocked without recipient consent', function (): void {
    $this->seed(CommunicationFoundationSeeder::class);
    $company = Company::factory()->create();

    app(CommunicationDispatchService::class)->queue(
        $company,
        'document.manual_share',
        CommunicationChannel::Email,
        ['to_email' => 'customer@example.test', 'subject' => 'Test', 'body' => 'Body'],
        ['subject_type' => 'party', 'subject_id' => 'party-1'],
        creditMicros: 0,
    );
})->throws(CommunicationConsentException::class);
