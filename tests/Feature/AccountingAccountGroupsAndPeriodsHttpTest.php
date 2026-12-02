<?php

use App\Domains\Accounting\AccountingActivationLifecycleService;
use App\Domains\Accounting\AccountingPeriodService;
use App\Domains\Accounting\AccountingWorkspaceService;
use App\Domains\Accounting\Enums\AccountingPeriodStatus;
use App\Models\AccountGroup;
use App\Support\Tenant\TenantContextHolder;
use Database\Seeders\RbacSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\TdsReferenceRulesSeeder;
use Illuminate\Support\Facades\Cache;

require_once __DIR__.'/../Support/BrokerLorryHireHelpers.php';
require_once __DIR__.'/../Support/AccountingHttpHelpers.php';

beforeEach(function () {
    TenantContextHolder::clear();
    Cache::flush();
    (new RbacSeeder)->run();
    (new SubscriptionCatalogueSeeder)->run();
    (new TdsReferenceRulesSeeder)->run();
});

afterEach(function () {
    TenantContextHolder::clear();
});

function accountingGroupsCtx(): array
{
    $ctx = brokerWorkspace(['accounting']);
    app(AccountingWorkspaceService::class)->bootstrap($ctx['company']);
    app(AccountingActivationLifecycleService::class)->activateCutover(
        $ctx['company']->fresh(),
        $ctx['owner'],
        null,
        $ctx['branch'],
    );

    return $ctx;
}

test('account groups index lists system groups and creates custom group', function () {
    $ctx = accountingGroupsCtx();
    accountingActAs($ctx, $ctx['owner']);

    $this->get(route('branch.accounting.account-groups.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('accounting/account-groups/index')
            ->has('groups')
            ->where('permissions.can_create', true));

    accountingActAs($ctx, $ctx['owner']);
    $this->post(route('branch.accounting.account-groups.store'), [
        'name' => 'Custom Operating Expenses',
        'nature' => 'expense',
        'parent_id' => null,
        'sort_order' => 420,
    ])->assertRedirect(route('branch.accounting.account-groups.index'));

    expect(AccountGroup::query()
        ->where('company_id', $ctx['company']->id)
        ->where('name', 'Custom Operating Expenses')
        ->where('is_system', false)
        ->exists())->toBeTrue();
});

test('financial year periods can be closed and reopened', function () {
    $ctx = accountingGroupsCtx();
    accountingActAs($ctx, $ctx['owner']);

    $period = app(AccountingPeriodService::class)->ensureCurrentFinancialYear($ctx['company']);

    $this->get(route('branch.accounting.periods.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('accounting/periods/index')
            ->has('periods'));

    accountingActAs($ctx, $ctx['owner']);
    $this->post(route('branch.accounting.periods.close', $period), [
        'remark' => 'Year-end close for testing',
    ])->assertRedirect(route('branch.accounting.periods.index'));

    expect($period->fresh()->status)->toBe(AccountingPeriodStatus::Closed);

    accountingActAs($ctx, $ctx['owner']);
    $this->post(route('branch.accounting.periods.reopen', $period), [
        'remark' => 'Reopen for corrective posting',
    ])->assertRedirect(route('branch.accounting.periods.index'));

    expect($period->fresh()->status)->toBe(AccountingPeriodStatus::Open);
});

test('tds periods index renders for accounting company', function () {
    $ctx = accountingGroupsCtx();
    accountingActAs($ctx, $ctx['owner']);

    $this->get(route('branch.accounting.tds-periods.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('accounting/tds-periods/index')
            ->has('periods')
            ->has('submissionDay'));
});
