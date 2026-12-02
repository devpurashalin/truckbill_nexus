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
     * blocked by the login rate limiter. Clears the Customer web-session registry and
     * version stamp so AUTH_CUSTOMER_SESSION_TEST_CLAIM can claim whatever session id
     * the next HTTP request actually uses — pre-registering session()->getId() before
     * the request is unreliable because the testing kernel starts a different id.
     *
     * Call again before each mutating request after an Inertia GET that may regenerate
     * the session id.
     *
     * @param  array<string, mixed>  $ctx
     */
    function accountingActAs(array $ctx, User $user, string $password = 'owner-secret'): void
    {
        unset($password);

        test()->withoutMiddleware(PreventRequestForgery::class);
        test()->flushSession();
        CustomerWebSession::query()->where('user_id', $user->id)->delete();
        test()->actingAs($user);
        session()->forget(WebSessionService::SESSION_VERSION_KEY);
        seedBranchSession($ctx['company'], $ctx['branch']);
        test()->assertAuthenticatedAs($user);
    }
}
