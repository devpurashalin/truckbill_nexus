<?php

use App\Domains\Auth\WebSessionService;
use App\Models\CustomerWebSession;
use App\Models\User;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;

if (! function_exists('accountingActAs')) {
    /**
     * Authenticated Branch Panel session with company/branch workspace context.
     *
     * Uses actingAs (not Fortify login) so repeated accounting HTTP assertions are not
     * blocked by the login rate limiter.
     *
     * @param  array<string, mixed>  $ctx
     */
    function accountingActAs(array $ctx, User $user, string $password = 'owner-secret'): void
    {
        unset($password);

        if (auth()->check()) {
            auth()->logout();
        }

        test()->flushSession();
        CustomerWebSession::query()->where('user_id', $user->id)->delete();

        test()->actingAs($user);
        session()->forget(WebSessionService::SESSION_VERSION_KEY);
        seedBranchSession($ctx['company'], $ctx['branch']);

        test()->withoutMiddleware(PreventRequestForgery::class);
        test()->assertAuthenticatedAs($user);
    }
}
