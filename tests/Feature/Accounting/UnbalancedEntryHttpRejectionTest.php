<?php

use App\Domains\Accounting\ChartOfAccountsBootstrapService;
use App\Domains\Auth\WebSessionService;
use App\Domains\Rbac\PermissionCodes;
use App\Models\AccountingVoucher;
use App\Models\GlLedger;
use App\Support\Tenant\TenantContextHolder;
use Database\Seeders\RbacSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Support\Facades\Cache;

require_once __DIR__.'/../../Support/OwnFleetTripHelpers.php';

beforeEach(function () {
    TenantContextHolder::clear();
    Cache::flush();
    (new RbacSeeder)->run();
    (new SubscriptionCatalogueSeeder)->run();
    $this->withoutMiddleware(PreventRequestForgery::class);
});

afterEach(function () {
    TenantContextHolder::clear();
});

/**
 * @return array{0: array<string, mixed>, 1: GlLedger, 2: GlLedger}
 */
function unbalancedEntryContext(): array
{
    $ctx = tripWorkspace(['broker'], ['accounting']);
    tripGrant('customer.admin', PermissionCodes::BRANCH_ACCOUNTING_VOUCHER_CREATE);
    tripGrant('customer.admin', PermissionCodes::BRANCH_ACCOUNTING_VIEW);
    tripActivate($ctx['company'], $ctx['branch']);

    app(ChartOfAccountsBootstrapService::class)->ensureDefaults($ctx['company']);
    $cash = GlLedger::query()->where('company_id', $ctx['company']->id)->where('name', 'Cash')->firstOrFail();
    $capital = GlLedger::query()->where('company_id', $ctx['company']->id)->where('name', 'Capital')->firstOrFail();

    test()->flushSession();
    test()->actingAs($ctx['member']);
    session()->forget(WebSessionService::SESSION_VERSION_KEY);
    seedBranchSession($ctx['company'], $ctx['branch']);

    return [$ctx, $cash, $capital];
}

it('rejects an unbalanced manual voucher submitted over HTTP', function (): void {
    [$ctx, $cash, $capital] = unbalancedEntryContext();

    $this->post(route('branch.accounting.vouchers.store'), [
        'voucher_type' => 'journal',
        'voucher_date' => now()->toDateString(),
        'lines' => [
            ['gl_ledger_id' => $cash->id, 'debit_amount' => '1000.00', 'credit_amount' => ''],
            ['gl_ledger_id' => $capital->id, 'debit_amount' => '', 'credit_amount' => '900.00'],
        ],
    ])->assertSessionHasErrors('lines');

    expect(AccountingVoucher::query()->where('company_id', $ctx['company']->id)->count())->toBe(0);
});

it('rejects unbalanced opening balances submitted over HTTP', function (): void {
    [$ctx, $cash, $capital] = unbalancedEntryContext();

    $this->post(route('branch.accounting.opening-balances.store'), [
        'as_of_date' => now()->toDateString(),
        'lines' => [
            ['gl_ledger_id' => $cash->id, 'debit_amount' => '2500.00', 'credit_amount' => '0'],
            ['gl_ledger_id' => $capital->id, 'debit_amount' => '0', 'credit_amount' => '2400.00'],
        ],
    ])->assertSessionHasErrors('lines');

    expect(AccountingVoucher::query()->where('company_id', $ctx['company']->id)->count())->toBe(0);
});

it('posts a balanced manual voucher submitted over HTTP', function (): void {
    [$ctx, $cash, $capital] = unbalancedEntryContext();

    $this->post(route('branch.accounting.vouchers.store'), [
        'voucher_type' => 'journal',
        'voucher_date' => now()->toDateString(),
        'lines' => [
            ['gl_ledger_id' => $cash->id, 'debit_amount' => '1000.00', 'credit_amount' => ''],
            ['gl_ledger_id' => $capital->id, 'debit_amount' => '', 'credit_amount' => '1000.00'],
        ],
    ])->assertSessionHasNoErrors()->assertRedirect();

    $voucher = AccountingVoucher::query()->where('company_id', $ctx['company']->id)->sole();
    expect((string) $voucher->total_debit)->toBe('1000.00')
        ->and((string) $voucher->total_credit)->toBe('1000.00');
});
