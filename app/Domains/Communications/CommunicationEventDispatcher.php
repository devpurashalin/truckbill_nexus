<?php

declare(strict_types=1);

namespace App\Domains\Communications;

use App\Domains\Communications\Enums\CommunicationChannel;
use App\Models\Company;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Central after-commit operational notification pipeline.
 */
final class CommunicationEventDispatcher
{
    public function __construct(
        private readonly InAppNotificationService $inApp,
        private readonly CommunicationDispatchService $dispatch,
    ) {}

    /**
     * @param  list<User>  $recipients
     * @param  array<string, mixed>  $routeParams
     */
    public function dispatchInAppAfterCommit(
        iterable $recipients,
        string $eventCode,
        string $category,
        string $title,
        string $body,
        ?Company $company = null,
        ?string $branchId = null,
        ?string $routeName = null,
        array $routeParams = [],
        ?string $dedupeKey = null,
    ): void {
        DB::afterCommit(function () use (
            $recipients,
            $eventCode,
            $category,
            $title,
            $body,
            $company,
            $branchId,
            $routeName,
            $routeParams,
            $dedupeKey,
        ): void {
            foreach ($recipients as $recipient) {
                $this->inApp->notify(
                    $recipient,
                    $eventCode,
                    $category,
                    $title,
                    $body,
                    $company?->id,
                    $branchId,
                    routeName: $routeName,
                    routeParams: $routeParams,
                    dedupeKey: $dedupeKey !== null ? $dedupeKey.':'.$recipient->id : null,
                );
            }
        });
    }

    /**
     * @param  array<string, mixed>  $payload
     * @param  array<string, mixed>  $recipientSnapshot
     */
    public function dispatchChargeableAfterCommit(
        Company $company,
        string $eventCode,
        CommunicationChannel $channel,
        array $payload,
        array $recipientSnapshot,
        ?string $dedupeKey = null,
        int $creditMicros = 1,
        ?User $actor = null,
    ): void {
        DB::afterCommit(function () use (
            $company,
            $eventCode,
            $channel,
            $payload,
            $recipientSnapshot,
            $dedupeKey,
            $creditMicros,
            $actor,
        ): void {
            $this->dispatch->queue(
                $company,
                $eventCode,
                $channel,
                $payload,
                $recipientSnapshot,
                dedupeKey: $dedupeKey,
                creditMicros: $creditMicros,
                actor: $actor,
            );
        });
    }
}
