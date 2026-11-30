import { expect, test, type Locator, type Page } from '@playwright/test';
import { loginAndEnterBrokerBranch } from '../fixtures/broker-workflow';

const SCREENSHOTS = 'storage/visual-certification/party-master-ui';
const LAPTOP_WIDTHS = [1280, 1366, 1440] as const;
const MULTI_ROLE_PARTY = 'Alpha Customer Consignor';
const PARTLOAD_CUSTOMER = 'Alpha Retail Customer';

async function expectNoPageOverflow(page: Page): Promise<void> {
    const overflow = await page.evaluate(
        () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
}

async function expectSingleLine(container: Locator): Promise<void> {
    const tops = await container.evaluate((element) =>
        Array.from(element.children).map((child) =>
            Math.round(child.getBoundingClientRect().top),
        ),
    );
    expect(tops.length).toBeGreaterThan(0);
    expect(new Set(tops).size).toBe(1);
}

async function openPartyFromRegister(
    page: Page,
    name: string,
    action: 'View party' | 'Edit party',
): Promise<void> {
    await page.goto(`/parties?q=${encodeURIComponent(name)}`);
    const row = page.getByRole('row').filter({ hasText: name }).first();
    await expect(row).toBeVisible({ timeout: 20_000 });
    await row.getByRole('link', { name: action }).click();
}

test.describe('Party Master and Lorry Hire UI corrections', () => {
    test.beforeEach(() => {
        test.skip(
            process.env.E2E_REQUIRE_DEMO !== '1',
            'Set E2E_REQUIRE_DEMO=1 after LocalDemoWorkspaceSeeder.',
        );
    });

    for (const width of LAPTOP_WIDTHS) {
        test(`party roles stay on one line at ${width}px`, async ({ page }) => {
            test.setTimeout(120_000);
            await page.setViewportSize({ width, height: 900 });
            await loginAndEnterBrokerBranch(page);

            await page.goto(
                `/parties?q=${encodeURIComponent(MULTI_ROLE_PARTY)}`,
            );
            const registerBadges = page
                .getByRole('row')
                .filter({ hasText: MULTI_ROLE_PARTY })
                .first()
                .getByTestId('party-role-badges');
            await expect(registerBadges).toBeVisible({ timeout: 20_000 });
            await expectSingleLine(registerBadges);
            await expectNoPageOverflow(page);
            await page.screenshot({
                path: `${SCREENSHOTS}/register-${width}.png`,
                fullPage: true,
            });

            await openPartyFromRegister(page, MULTI_ROLE_PARTY, 'View party');
            const viewBadges = page.getByTestId('party-role-badges').first();
            await expect(viewBadges).toBeVisible();
            await expectSingleLine(viewBadges);
            await expectNoPageOverflow(page);
            await page.screenshot({
                path: `${SCREENSHOTS}/view-${width}.png`,
                fullPage: true,
            });

            await openPartyFromRegister(page, MULTI_ROLE_PARTY, 'Edit party');
            const editRoles = page.getByTestId('party-role-options');
            await expect(editRoles).toBeVisible();
            await expectSingleLine(editRoles);
            await expectNoPageOverflow(page);
            await page.screenshot({
                path: `${SCREENSHOTS}/edit-${width}.png`,
                fullPage: true,
            });

            await page.goto('/parties/create');
            const createRoles = page.getByTestId('party-role-options');
            await expect(createRoles).toBeVisible();
            await expectSingleLine(createRoles);
            await expectNoPageOverflow(page);
            await page.screenshot({
                path: `${SCREENSHOTS}/create-${width}.png`,
                fullPage: true,
            });
        });
    }

    test('partload default charges follow the Customer role', async ({
        page,
    }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width: 1366, height: 900 });
        await loginAndEnterBrokerBranch(page);
        await page.goto('/parties/create');

        const roles = page.getByTestId('party-role-options');
        const charges = page.getByRole('heading', {
            name: 'Partload Default Charges',
        });
        const customerRole = roles.getByRole('checkbox', {
            name: 'Customer',
            exact: true,
        });

        if ((await customerRole.getAttribute('aria-checked')) === 'true') {
            await customerRole.click();
        }
        await expect(charges).toHaveCount(0);

        await customerRole.click();
        await expect(charges).toBeVisible();
        await page.screenshot({
            path: `${SCREENSHOTS}/create-customer-partload-charges.png`,
            fullPage: true,
        });

        await customerRole.click();
        await expect(charges).toHaveCount(0);

        await openPartyFromRegister(page, PARTLOAD_CUSTOMER, 'View party');
        await expect(
            page.getByText('Partload Default Charges').first(),
        ).toBeVisible();
        await page.screenshot({
            path: `${SCREENSHOTS}/view-partload-charges.png`,
            fullPage: true,
        });
    });

    test('lorry hire view shows TDS in the financial summary without snapshot metadata', async ({
        page,
    }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width: 1366, height: 900 });
        await loginAndEnterBrokerBranch(page);
        await page.goto('/broker/lorry-hires');
        await expect(page.getByTestId('good-hires-register')).toBeVisible({
            timeout: 20_000,
        });
        await page
            .getByTestId('good-hires-register')
            .getByRole('link', { name: 'Open lorry hire' })
            .first()
            .click();

        const summary = page.locator('.fb-financial-summary');
        await expect(summary).toBeVisible({ timeout: 20_000 });
        await expect(summary.getByText('TDS', { exact: true })).toBeVisible();
        await expect(summary.getByText('Net payable')).toBeVisible();
        await expect(page.getByText(/rule[_ ]code|snapshot/i)).toHaveCount(0);
        await page.screenshot({
            path: `${SCREENSHOTS}/lorry-hire-view-1366.png`,
            fullPage: true,
        });
    });
});
