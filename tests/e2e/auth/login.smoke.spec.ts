import { expect, test } from '@playwright/test';
import { demoCredentials, loginAs } from '../fixtures/auth';

/**
 * Smoke: login page renders, rejects invalid credentials, and the bootstrap
 * Internal Super Admin (InternalSuperAdminSeeder, credentials from the environment)
 * completes a real session lifecycle. Customer journeys require seeded demo personas.
 */
test.describe('authentication smoke', () => {
    test('login page is reachable', async ({ page }) => {
        await page.goto('/login');
        await expect(page.locator('#email')).toBeVisible();
        await expect(page.locator('#password')).toBeVisible();
    });

    test('invalid credentials stay on login', async ({ page }) => {
        await page.goto('/login');
        await page.locator('#email').fill('nobody@example.com');
        await page.locator('#password').fill('definitely-wrong');
        await page.getByRole('button', { name: /log in|sign in/i }).click();
        await expect(
            page.getByText(/these credentials do not match our records/i),
        ).toBeVisible();
        await expect(page).toHaveURL(/\/login/);
    });

    test('bootstrap super admin signs in, keeps the session and signs out', async ({
        page,
    }) => {
        const email = process.env.INTERNAL_SUPER_ADMIN_EMAIL ?? '';
        const password = process.env.INTERNAL_SUPER_ADMIN_PASSWORD ?? '';
        test.skip(
            email === '' || password === '',
            'Set INTERNAL_SUPER_ADMIN_EMAIL / INTERNAL_SUPER_ADMIN_PASSWORD used by InternalSuperAdminSeeder.',
        );

        await loginAs(page, email, password);
        await expect(page).toHaveURL(/\/dashboard$/);

        await page.reload();
        await expect(page).toHaveURL(/\/dashboard$/);

        await page.getByRole('button', { name: 'Open user menu' }).click();
        await page.locator('[data-test="logout-button"]').click();
        await expect(page).not.toHaveURL(/\/dashboard$/);

        await page.goto('/dashboard');
        await expect(page).toHaveURL(/\/login$/);
    });

    test('demo owner can authenticate when seeded', async ({ page }) => {
        test.skip(
            process.env.E2E_REQUIRE_DEMO !== '1',
            'Set E2E_REQUIRE_DEMO=1 after LocalDemoWorkspaceSeeder for authenticated journeys.',
        );

        const { email, password } = demoCredentials();
        await loginAs(page, email, password);
        await expect(page).toHaveURL(
            /\/(management|operations|workspace|owner|dashboard)/,
        );
    });
});
