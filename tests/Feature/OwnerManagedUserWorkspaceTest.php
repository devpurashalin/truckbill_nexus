<?php

declare(strict_types=1);

use App\Domains\Company\CompanyWorkspaceService;
use App\Models\User;
use Database\Seeders\RbacSeeder;
use Illuminate\Auth\Middleware\EnsureEmailIsVerified;
use Illuminate\Support\Facades\Hash;

beforeEach(function (): void {
    $this->seed(RbacSeeder::class);
});

test('owner can update managed user profile with remark', function (): void {
    $owner = User::factory()->customer()->create([
        'password' => Hash::make('owner-secret'),
        'email_verified_at' => now(),
    ]);
    $workspace = app(CompanyWorkspaceService::class);
    $company = $workspace->createCompany($owner, 'Workspace Co');
    $member = User::factory()->customer()->create([
        'name' => 'Before Name',
        'email_verified_at' => now(),
    ]);
    $workspace->addMembership($company, $member, 'Join');

    loginOwnerPanelCustomer($owner);
    $this->withoutMiddleware(EnsureEmailIsVerified::class);

    $this->post(route('owner.users.manage.profile', ['user' => $member]), [
        'name' => 'After Name',
        'remark' => 'Owner corrected display name',
    ])->assertRedirect(route('owner.users.manage', ['user' => $member]));

    expect($member->fresh()->name)->toBe('After Name');
});

test('owner cannot manage unrelated customer user workspace', function (): void {
    $ownerA = User::factory()->customer()->create([
        'password' => Hash::make('owner-secret'),
        'email_verified_at' => now(),
    ]);
    $ownerB = User::factory()->customer()->create(['email_verified_at' => now()]);
    $workspace = app(CompanyWorkspaceService::class);
    $workspace->createCompany($ownerA, 'Owner A Co');
    $companyB = $workspace->createCompany($ownerB, 'Other Co');
    $member = User::factory()->customer()->create(['email_verified_at' => now()]);
    $workspace->addMembership($companyB, $member, 'Join');

    loginOwnerPanelCustomer($ownerA);
    $this->withoutMiddleware(EnsureEmailIsVerified::class);

    $this->get(route('owner.users.manage', ['user' => $member]))->assertForbidden();
});

test('owner can deactivate managed user when authorized', function (): void {
    $owner = User::factory()->customer()->create([
        'password' => Hash::make('owner-secret'),
        'email_verified_at' => now(),
    ]);
    $workspace = app(CompanyWorkspaceService::class);
    $company = $workspace->createCompany($owner, 'Deactivate Co');
    $member = User::factory()->customer()->create(['email_verified_at' => now()]);
    $workspace->addMembership($company, $member, 'Join');

    loginOwnerPanelCustomer($owner);
    $this->withoutMiddleware(EnsureEmailIsVerified::class);

    $this->post(route('owner.users.manage.deactivate', ['user' => $member]), [
        'remark' => 'Left organization',
    ])->assertRedirect(route('owner.users.manage', ['user' => $member]));

    expect($member->fresh()->isDeactivated())->toBeTrue();
});
