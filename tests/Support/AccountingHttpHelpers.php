<?php

use App\Models\CustomerWebSession;
use App\Models\User;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;

if (! function_exists('accountingActAs')) {
    /**
     * Authenticated Branch Panel session via real login + workspace context switch.
     *
     * @param  array<string, mixed>  $ctx
     */
    function accountingActAs(array $ctx, User $user, string $password = 'owner-secret'): void
    {
        if (auth()->check()) {
            auth()->logout();
        }

        test()->flushSession();
        CustomerWebSession::query()->where('user_id', $user->id)->delete();

        $login = test()->withoutMiddleware(PreventRequestForgery::class)->post(route('login.store'), [
            'email' => $user->email,
            'password' => $password,
        ]);
        $login->assertRedirect();
        foreach ($login->headers->getCookies() as $cookie) {
            test()->withUnencryptedCookie($cookie->getName(), $cookie->getValue());
        }

        test()->withoutMiddleware(PreventRequestForgery::class)
            ->post(route('workspace.context.branch', [
                'company' => $ctx['company'],
                'branch' => $ctx['branch'],
            ]))
            ->assertRedirect();
    }
}
