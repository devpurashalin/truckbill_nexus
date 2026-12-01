import { expect, test } from '@playwright/test';
import { demoCredentials, loginAs } from '../fixtures/auth';
import { certifyConfirmation } from '../fixtures/confirmation-certification';
import { enterDemoAlphaBranch } from '../fixtures/demo-workspace';

test.describe('OwnFleet trip invoice payment confirmation', () => {
    test.beforeEach(() => {
        test.skip(
            process.env.E2E_REQUIRE_DEMO !== '1',
            'Set E2E_REQUIRE_DEMO=1 after LocalDemoWorkspaceSeeder.',
        );
    });

    test('reviews a customer payment and returns to the form', async ({
        page,
    }) => {
        test.setTimeout(180_000);
        const { email, password } = demoCredentials();
        await loginAs(page, email, password);
        await enterDemoAlphaBranch(page);

        await page.goto('/invoices?source=own_fleet');
        const row = page.getByRole('row', { name: /DEMO-OF-INV-PARTIAL/ });
        await row.getByRole('link', { name: 'View invoice' }).click();
        await page.getByRole('tab', { name: /Payments/i }).click();
        await page.getByRole('button', { name: 'Record payment' }).click();
        await page.locator('#amount_received').fill('1000');
        await page.locator('#reference').fill('UTR-CERT');
        const mode = page.locator('#payment_mode_id');
        const modeValue = await mode
            .locator('option[value]:not([value=""])')
            .first()
            .getAttribute('value');
        if (modeValue) {
            await mode.selectOption(modeValue);
        }
        await page.getByRole('button', { name: 'Review payment' }).click();
        await expect(
            page.getByTestId('trip-invoice-payment-confirmation'),
        ).toBeVisible();
        const payment = await certifyConfirmation(
            page,
            'trip-invoice',
            'payment',
        );
        await expect(payment.getByText('Confirm Payment')).toBeVisible();
        await expect(
            payment.getByTestId('trip-invoice-payment-confirmation'),
        ).toContainText('UTR-CERT');
        await expect(
            payment.getByTestId('trip-invoice-payment-summary'),
        ).toBeVisible();
        await payment.getByRole('button', { name: 'Back to Edit' }).click();
        await expect(page.locator('#amount_received')).toHaveValue('1000');
        await expect(page.locator('#reference')).toHaveValue('UTR-CERT');
    });
});
