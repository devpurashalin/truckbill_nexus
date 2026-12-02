<?php

use App\Domains\Rbac\PermissionCodes;
use App\Support\Tenant\TenantContextHolder;
use Database\Seeders\RbacSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Support\Facades\Cache;
use Inertia\Testing\AssertableInertia;

require_once __DIR__.'/../../Support/OwnFleetTripHelpers.php';
require_once __DIR__.'/../../Support/AccountingHttpHelpers.php';

beforeEach(function () {
    TenantContextHolder::clear();
    Cache::flush();
    (new RbacSeeder)->run();
    (new SubscriptionCatalogueSeeder)->run();
});

afterEach(function () {
    TenantContextHolder::clear();
});

it('sends shortcut metadata and ledger bill references to the voucher create page', function (): void {
    $ctx = tripWorkspace(['broker'], ['accounting']);
    tripGrant('customer.admin', PermissionCodes::BRANCH_ACCOUNTING_VIEW);
    tripGrant('customer.admin', PermissionCodes::BRANCH_ACCOUNTING_VOUCHER_CREATE);
    accountingActAs($ctx, $ctx['member'], 'member-secret');

    $this->get(route('branch.accounting.vouchers.create', ['voucher_type' => 'receipt']))
        ->assertOk()
        ->assertInertia(fn (AssertableInertia $page) => $page
            ->component('accounting/vouchers/create')
            ->where('defaultVoucherType', 'receipt')
            ->where('shortcuts', function ($shortcuts): bool {
                $byId = collect($shortcuts)->keyBy('id');

                expect($byId->keys()->all())->toBe([
                    'contra',
                    'payment',
                    'receipt',
                    'journal',
                    'sales',
                    'purchase',
                    'credit_note',
                    'debit_note',
                    'ledger_quick_add',
                    'add_line',
                    'remove_line',
                    'review',
                    'close',
                    'help',
                ])
                    ->and($byId['contra']['keys'])->toBe('F4')
                    ->and($byId['contra']['voucher_type'])->toBe('contra')
                    ->and($byId['payment']['keys'])->toBe('F5')
                    ->and($byId['receipt']['keys'])->toBe('F6')
                    ->and($byId['journal']['keys'])->toBe('F7')
                    ->and($byId['sales']['keys'])->toBe('F8')
                    ->and($byId['purchase']['keys'])->toBe('F9')
                    ->and($byId['credit_note']['keys'])->toBe('Ctrl+Shift+C')
                    ->and($byId['credit_note']['mac_keys'])->toBe('⌘⇧C')
                    ->and($byId['debit_note']['keys'])->toBe('Ctrl+Shift+D')
                    ->and($byId['debit_note']['mac_keys'])->toBe('⌘⇧D')
                    ->and($byId['ledger_quick_add']['keys'])->toBe('Ctrl+Shift+L')
                    ->and($byId['ledger_quick_add']['mac_keys'])->toBe('⌘⇧L')
                    ->and($byId['review']['keys'])->toBe('Ctrl+Enter')
                    ->and($byId['review']['mac_keys'])->toBe('⌘↩')
                    ->and($byId['close']['keys'])->toBe('Escape')
                    ->and($byId['add_line']['mac_keys'])->toBe('⌥↩')
                    ->and($byId['remove_line']['mac_keys'])->toBe('⌥⌫');

                return true;
            })
            ->where('ledgers', function ($ledgers): bool {
                $byName = collect($ledgers)->keyBy('name');

                expect($byName['Customer Receivables']['bill_reference'])->toBe('receivable')
                    ->and($byName['Transporter Payables']['bill_reference'])->toBe('payable')
                    ->and($byName['Vendor Payables']['bill_reference'])->toBe('payable')
                    ->and($byName['Cash']['bill_reference'])->toBeNull()
                    ->and($byName['TDS Receivable']['bill_reference'])->toBeNull();

                return true;
            }));
});

it('sends the same shortcut metadata to the accounting workspace', function (): void {
    $ctx = tripWorkspace(['broker'], ['accounting']);
    tripGrant('customer.admin', PermissionCodes::BRANCH_ACCOUNTING_VIEW);
    tripGrant('customer.admin', PermissionCodes::BRANCH_ACCOUNTING_VOUCHER_CREATE);
    accountingActAs($ctx, $ctx['member'], 'member-secret');

    $this->get(route('branch.accounting.workspace'))
        ->assertOk()
        ->assertInertia(fn (AssertableInertia $page) => $page
            ->component('accounting/workspace')
            ->where('shortcuts', function ($shortcuts): bool {
                $byId = collect($shortcuts)->keyBy('id');

                expect($byId['payment']['keys'])->toBe('F5')
                    ->and($byId['payment']['voucher_type'])->toBe('payment')
                    ->and($byId['credit_note']['mac_keys'])->toBe('⌘⇧C')
                    ->and($byId['review']['keys'])->toBe('Ctrl+Enter');

                return true;
            }));
});
