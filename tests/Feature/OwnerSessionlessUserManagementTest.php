<?php

declare(strict_types=1);

use App\Domains\Company\CompanyWorkspaceService;
use App\Models\CompanyMembership;
use App\Models\User;
use App\Support\Tenant\TenantContextHolder;
use Database\Seeders\RbacSeeder;
use Illuminate\Auth\Middleware\EnsureEmailIsVerified;
use Illuminate\Support\Facades\Hash;

beforeEach(function (): void {
    TenantContextHolder::clear();
    $this->seed(RbacSeeder::class);
});

afterEach(function (): void {
    TenantContextHolder::clear();
});

test('owner can open manage user without management company session', function (): void {
    $owner = User::factory()->customer()->create([
        'password' => Hash::make('owner-secret'),
        'email_verified_at' => now(),
    ]);
    $workspace = app(CompanyWorkspaceService::class);
    $company = $workspace->createCompany($owner, 'Sessionless Co');
    $member = User::factory()->customer()->create([
        'password' => Hash::make('member-secret'),
        'email_verified_at' => now(),
    ]);
    $membership = $workspace->addMembership($company, $member, 'Join');

    loginOwnerPanelCustomer($owner);
    $this->withoutMiddleware(EnsureEmailIsVerified::class);

    $this->get(route('owner.users.all'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->has('memberships.data.0.urls.manage'));

    $this->get(route('owner.users.manage', ['user' => $member]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('owner/users/manage')
            ->where('user.id', $member->id)
            ->has('memberships', 1));

    $this->get(route('owner.companies.users.show', [
        'company' => $company,
        'membership' => $membership,
    ]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('owner/users/show')
            ->where('membership.id', $membership->id)
            ->where('company.id', $company->id));

    expect(CompanyMembership::query()->find($membership->id))->not->toBeNull();
});

test('non-owner cannot open another company manage user url', function (): void {
    $ownerA = User::factory()->customer()->create([
        'password' => Hash::make('owner-secret'),
        'email_verified_at' => now(),
    ]);
    $ownerB = User::factory()->customer()->create(['email_verified_at' => now()]);
    $workspace = app(CompanyWorkspaceService::class);
    $companyB = $workspace->createCompany($ownerB, 'Co B');
    $member = User::factory()->customer()->create(['email_verified_at' => now()]);
    $membershipB = $workspace->addMembership($companyB, $member, 'Join');

    loginOwnerPanelCustomer($ownerA);
    $this->withoutMiddleware(EnsureEmailIsVerified::class);

    $this->get(route('owner.companies.users.show', [
        'company' => $companyB,
        'membership' => $membershipB,
    ]))->assertForbidden();

    $this->get(route('owner.users.manage', ['user' => $member]))->assertForbidden();
});
