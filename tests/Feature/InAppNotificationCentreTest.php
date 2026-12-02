<?php

declare(strict_types=1);

use App\Domains\Communications\InAppNotificationService;
use App\Models\InAppNotification;
use App\Models\User;
use App\Http\Middleware\EnforceWebSessionPolicy;
use Illuminate\Auth\Middleware\EnsureEmailIsVerified;

test('user can list and mark in-app notifications', function (): void {
    $user = User::factory()->customer()->create(['email_verified_at' => now()]);
    $service = app(InAppNotificationService::class);

    $service->notify(
        $user,
        'user.management.updated',
        'security',
        'Profile updated',
        'An administrator updated your profile.',
        dedupeKey: 'profile-1',
    );

    $this->actingAs($user);
    $this->withoutMiddleware([
        EnsureEmailIsVerified::class,
        EnforceWebSessionPolicy::class,
    ]);

    $this->get(route('notifications.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('notifications/index')
            ->where('unread_count', 1));

    $notification = InAppNotification::query()->where('recipient_user_id', $user->id)->first();
    expect($notification)->not->toBeNull();

    $this->post(route('notifications.mark-read', ['notification' => $notification]))
        ->assertRedirect(route('notifications.index'));

    expect(app(InAppNotificationService::class)->unreadCount($user))->toBe(0);
});
