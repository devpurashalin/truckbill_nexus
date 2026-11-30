import { expect, test, type Page } from '@playwright/test';
import { loginAndEnterBrokerBranch } from '../fixtures/broker-workflow';

/** Demo truck registrations derive from the company id, so trucks are matched by owner name. */
const NO_DECLARATION_TRUCK = /Demo Broker No Declaration/;
const DECLARED_TRUCK = /Demo Broker Owner Transporter/;
const SCREENSHOTS = 'storage/visual-certification/owner-declaration';

async function pickTruck(page: Page, owner: RegExp): Promise<void> {
    await page.locator('#vehicle_id-trigger').click();
    const option = page
        .getByRole('listbox')
        .getByRole('option', { name: owner })
        .first();
    await expect(option).toBeVisible({ timeout: 10_000 });
    await option.click();
    await confirmSwitchTruckIfShown(page);
    await confirmPayeeDialogIfShown(page);
}

async function confirmSwitchTruckIfShown(page: Page): Promise<void> {
    const switchBtn = page.getByRole('button', {
        name: 'Switch Truck',
        exact: true,
    });
    try {
        await switchBtn.waitFor({ state: 'visible', timeout: 1_500 });
        await switchBtn.click();
        await expect(switchBtn).toBeHidden();
    } catch {
        // No vehicle-switch confirmation required when no incompatible data is present.
    }
}

async function confirmPayeeDialogIfShown(page: Page): Promise<void> {
    const confirm = page.getByRole('button', { name: 'Confirm Payee' });
    try {
        await confirm.waitFor({ state: 'visible', timeout: 1_500 });
        await confirm.click();
        await expect(confirm).toBeHidden();
    } catch {
        // No payee prompt for this selection.
    }
}

async function choosePayTo(
    page: Page,
    payTo: 'Truck Owner' | 'Agency',
): Promise<void> {
    await page.getByRole('button', { name: payTo, exact: true }).click();
    await confirmPayeeDialogIfShown(page);
}

async function expectWarning(page: Page, visible: boolean): Promise<void> {
    const warning = page.getByTestId('owner-declaration-warning');
    if (visible) {
        await expect(warning).toBeVisible();
        await expect(warning).toContainText('Declaration Not Submitted');
        await expect(warning).toContainText(
            'The selected Truck Owner has not submitted the TDS declaration. Applicable TDS will be deducted as per the configured TDS rules.',
        );
        await expect(warning.getByRole('button')).toHaveCount(0);
        await expect(warning.getByRole('checkbox')).toHaveCount(0);
    } else {
        await expect(warning).toHaveCount(0);
    }
}

async function exerciseWarning(page: Page, shot: string): Promise<void> {
    await pickTruck(page, NO_DECLARATION_TRUCK);
    await choosePayTo(page, 'Truck Owner');
    await expectWarning(page, true);
    await expect(page.getByTestId('owner-declaration-warning')).toHaveCount(1);
    await page.screenshot({
        path: `${SCREENSHOTS}/${shot}-warning.png`,
        fullPage: true,
    });

    await choosePayTo(page, 'Agency');
    await expectWarning(page, false);

    await choosePayTo(page, 'Truck Owner');
    await expectWarning(page, true);

    await pickTruck(page, DECLARED_TRUCK);
    await choosePayTo(page, 'Truck Owner');
    await expectWarning(page, false);
    await page.screenshot({
        path: `${SCREENSHOTS}/${shot}-declared.png`,
        fullPage: true,
    });

    await pickTruck(page, NO_DECLARATION_TRUCK);
    await choosePayTo(page, 'Truck Owner');
    await expectWarning(page, true);
}

test.describe('Bilty owner declaration warning', () => {
    test.beforeEach(() => {
        test.skip(
            process.env.E2E_REQUIRE_DEMO !== '1',
            'Set E2E_REQUIRE_DEMO=1 after LocalDemoWorkspaceSeeder.',
        );
    });

    test('Normal Bilty create shows a non-blocking warning for an undeclared owner', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await loginAndEnterBrokerBranch(page);
        await page.goto('/lorry-receipts/create');
        await expect(page.locator('#vehicle_id-trigger')).toBeVisible();
        await exerciseWarning(page, 'normal-bilty');
    });

    test('Linked Bilty create shows the warning once under Shared Transport Details', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await loginAndEnterBrokerBranch(page);
        await page.goto('/broker/linked-bilties/create');
        await expect(page.getByTestId('linked-bilty-form')).toBeVisible();
        await exerciseWarning(page, 'linked-bilty');
        await expect(
            page
                .getByTestId('linked-bilty-form')
                .getByTestId('owner-declaration-warning'),
        ).toHaveCount(1);
    });
});
