<?php

declare(strict_types=1);

namespace App\Domains\Communications;

use App\Models\InAppNotification;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

final class InAppNotificationService
{
    /**
     * @param  array<string, mixed>  $routeParams
     */
    public function notify(
        User $recipient,
        string $eventCode,
        string $category,
        string $title,
        string $body,
        ?string $companyId = null,
        ?string $branchId = null,
        ?string $sourceType = null,
        ?string $sourceId = null,
        ?string $routeName = null,
        array $routeParams = [],
        ?string $dedupeKey = null,
    ): InAppNotification {
        $normalizedDedupe = $dedupeKey ?? Str::uuid()->toString();

        $existing = InAppNotification::query()
            ->where('recipient_user_id', $recipient->id)
            ->where('dedupe_key', $normalizedDedupe)
            ->first();

        if ($existing !== null) {
            return $existing;
        }

        return InAppNotification::query()->create([
            'recipient_user_id' => $recipient->id,
            'company_id' => $companyId,
            'branch_id' => $branchId,
            'event_code' => $eventCode,
            'category' => $category,
            'title' => $title,
            'body' => $body,
            'source_type' => $sourceType,
            'source_id' => $sourceId,
            'route_name' => $routeName,
            'route_params' => $routeParams === [] ? null : $routeParams,
            'dedupe_key' => $normalizedDedupe,
        ]);
    }

    public function unreadCount(User $recipient): int
    {
        return InAppNotification::query()
            ->where('recipient_user_id', $recipient->id)
            ->whereNull('read_at')
            ->count();
    }

    /**
     * @return Collection<int, InAppNotification>
     */
    public function recent(User $recipient, int $limit = 20): Collection
    {
        return InAppNotification::query()
            ->where('recipient_user_id', $recipient->id)
            ->orderByDesc('created_at')
            ->limit($limit)
            ->get();
    }

    /**
     * @return Builder<InAppNotification>
     */
    public function historyQuery(User $recipient, ?string $category = null, ?string $read = null): Builder
    {
        $query = InAppNotification::query()
            ->where('recipient_user_id', $recipient->id)
            ->orderByDesc('created_at');

        if ($category !== null && $category !== '') {
            $query->where('category', $category);
        }

        if ($read === 'read') {
            $query->whereNotNull('read_at');
        } elseif ($read === 'unread') {
            $query->whereNull('read_at');
        }

        return $query;
    }

    public function markRead(User $recipient, InAppNotification $notification): InAppNotification
    {
        if ((int) $notification->recipient_user_id !== (int) $recipient->id) {
            abort(403);
        }

        if ($notification->read_at === null) {
            InAppNotification::query()
                ->whereKey($notification->id)
                ->where('recipient_user_id', $recipient->id)
                ->whereNull('read_at')
                ->update(['read_at' => now()]);
        }

        return $notification->refresh();
    }

    public function markAllRead(User $recipient): int
    {
        return InAppNotification::query()
            ->where('recipient_user_id', $recipient->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);
    }
}
