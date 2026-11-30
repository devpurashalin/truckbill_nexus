import { expect, test, type Locator, type Page } from '@playwright/test';
import {
    createPartloadLrViaUi,
    fillPartloadBiltyForm,
    fillPartloadChallanForm,
    loginAndEnterPartloadBranch,
    readCreatedPartloadLr,
    selectOptionAt,
} from '../fixtures/partload-workflow';

/**
 * Partload confirmations (Area D) across the Bilty → Challan → Main Challan →
 * Inward → Delivery Receipt → Invoice lifecycle. Destructive dialogs are
 * reviewed and dismissed; the main challan and the invoice created here are
 * cancelled through their confirmations so no draft documents remain.
 */
const SCREENSHOT_DIR = 'storage/visual-certification/confirmations/partload';
const VIEWPORTS = [
    { width: 1280, height: 800 },
    { width: 1366, height: 768 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
] as const;
const DELIVERY_RECEIPT_SHOW_URL =
    /\/partload\/delivery-receipts\/(?!create)[^/?]+$/;
const LONG_GOODS =
    'Industrial hydraulic pump assemblies with spare impellers, gaskets and calibration certificates';

function confirmationDialog(page: Page): Locator {
    return page.getByTestId('confirmation-dialog');
}

async function settleLayout(page: Page): Promise<void> {
    await page.evaluate(
        () =>
            new Promise<void>((resolve) =>
                requestAnimationFrame(() =>
                    requestAnimationFrame(() => resolve()),
                ),
            ),
    );
}

async function certifyViewports(page: Page, name: string): Promise<void> {
    const dialog = confirmationDialog(page);
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(
        page.locator('[data-searchable-combobox-panel]:visible'),
    ).toHaveCount(0);
    for (const viewport of VIEWPORTS) {
        await page.setViewportSize(viewport);
        await expect(dialog).toBeVisible();
        await settleLayout(page);
        const overflow = await dialog
            .locator('[data-confirmation-body]')
            .evaluate((element) => element.scrollHeight - element.clientHeight);
        expect(
            overflow,
            `${name} body scrolls at ${viewport.width}x${viewport.height}`,
        ).toBeLessThanOrEqual(1);
        await page.screenshot({
            path: `${SCREENSHOT_DIR}/${name}-${viewport.width}x${viewport.height}.png`,
            animations: 'disabled',
        });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
}

async function dismiss(page: Page): Promise<void> {
    await confirmationDialog(page)
        .getByRole('button', { name: /^(Back to Edit|Go Back)$/ })
        .click();
    await expect(confirmationDialog(page)).toHaveCount(0);
}

async function confirm(page: Page, remark?: string): Promise<void> {
    const dialog = confirmationDialog(page);
    if (remark !== undefined) {
        await dialog.locator('#confirmation-reason').fill(remark);
    }
    await dialog.getByTestId('confirmation-confirm').click();
    await expect(dialog).toHaveCount(0, { timeout: 30_000 });
}

async function waitForToastsToClear(page: Page): Promise<void> {
    await expect(page.locator('[data-sonner-toast]')).toHaveCount(0, {
        timeout: 15_000,
    });
}

test.describe('Partload confirmation dialogs', () => {
    test.beforeEach(async ({ page }) => {
        test.skip(
            process.env.E2E_REQUIRE_DEMO !== '1',
            'Set E2E_REQUIRE_DEMO=1 after LocalDemoWorkspaceSeeder.',
        );
        test.setTimeout(900_000);
        await page.setViewportSize({ width: 1440, height: 900 });
        await loginAndEnterPartloadBranch(page);
    });

    test('lifecycle confirmations render at every certified resolution', async ({
        page,
    }) => {
        const goods = `${LONG_GOODS} ${Date.now()}`;
        const dialog = confirmationDialog(page);

        const bilty =
            await test.step('Bilty create, edit, cancel and delete reviews', async () => {
                await fillPartloadBiltyForm(page, goods);
                await page
                    .getByRole('button', { name: 'Review & Save Bilty' })
                    .click();
                await expect(dialog).toHaveAttribute(
                    'data-confirmation-tone',
                    'create',
                );
                await certifyViewports(page, 'bilty-create-long-goods');
                await dismiss(page);
                await expect(
                    page.locator('input[name="goods[0][goods_description]"]'),
                ).toHaveValue(goods);
                await page
                    .getByRole('button', { name: 'Review & Save Bilty' })
                    .click();
                await dialog
                    .getByRole('button', { name: 'Confirm & Create' })
                    .click();
                const created = await readCreatedPartloadLr(page, goods);

                await page.getByRole('link', { name: 'Edit Bilty' }).click();
                await page
                    .locator('input[name="goods[0][freight_rate]"]')
                    .locator('visible=true')
                    .fill('2750');
                await page
                    .getByRole('button', { name: 'Review & Update Bilty' })
                    .click();
                await expect(
                    dialog.getByTestId('change-comparison-table'),
                ).toBeVisible();
                await certifyViewports(page, 'bilty-edit-comparison');
                await dismiss(page);

                await page.goto(created.lrPath);
                await page
                    .getByRole('button', { name: 'Cancel', exact: true })
                    .click();
                await expect(dialog).toHaveAttribute(
                    'data-confirmation-tone',
                    'cancel',
                );
                await certifyViewports(page, 'bilty-cancel');
                await dismiss(page);

                await page.goto('/partload/bilties');
                const row = page
                    .locator('table tbody tr')
                    .filter({ hasText: created.lrNumber ?? goods })
                    .first();
                await row.getByRole('button', { name: 'Delete Bilty' }).click();
                await expect(dialog).toHaveAttribute(
                    'data-confirmation-tone',
                    'delete',
                );
                await certifyViewports(page, 'bilty-delete');
                await dismiss(page);

                return created;
            });

        const second = await createPartloadLrViaUi(
            page,
            `Second consignment ${Date.now()}`,
        );
        const lrNumbers = [bilty.lrNumber, second.lrNumber].filter(
            (value): value is string => value !== null,
        );

        const challanPath =
            await test.step('Challan draft, dispatch and cancel reviews', async () => {
                await fillPartloadChallanForm(page, lrNumbers);
                await page
                    .getByRole('button', { name: 'Review & Save Draft' })
                    .click();
                await expect(
                    dialog
                        .getByTestId('challan-bilties-review')
                        .getByText(lrNumbers[0], { exact: true }),
                ).toBeVisible();
                await certifyViewports(page, 'challan-create-bulk');
                await confirm(page);
                await expect(page).toHaveURL(
                    /\/partload\/challans\/(?!create$)[^/]+$/,
                    {
                        timeout: 30_000,
                    },
                );
                await waitForToastsToClear(page);

                await page
                    .getByRole('button', { name: 'Dispatch', exact: true })
                    .click();
                await certifyViewports(page, 'challan-dispatch');
                await dismiss(page);
                await page
                    .getByRole('button', { name: 'Cancel Challan' })
                    .click();
                await certifyViewports(page, 'challan-cancel-draft');
                await dismiss(page);

                return page.url();
            });
        const challanNumber = (await page.title()).match(
            /Challan\s+(\S+)/i,
        )?.[1];

        await test.step('Main challan create, dispatch and cancel reviews', async () => {
            await page.goto('/partload/main-challans/create');
            const pick = page
                .locator('table tbody tr')
                .filter({ hasText: challanNumber ?? '' })
                .locator('input[type="checkbox"][aria-label^="Select"]')
                .first();
            await expect(pick).toBeVisible({ timeout: 20_000 });
            await pick.check();
            await selectOptionAt(page, '#from_station_id', 0);
            await selectOptionAt(page, '#to_station_id', 1);
            await selectOptionAt(page, '#vehicle_id', 0);
            await selectOptionAt(page, '#driver_party_id', 0);
            await page.locator('#truck_freight').fill('125000');
            await page
                .getByRole('button', { name: 'Review & Save Draft' })
                .click();
            await certifyViewports(page, 'main-challan-create');
            await confirm(page);
            await expect(page).toHaveURL(
                /\/partload\/main-challans\/(?!create$)[^/]+$/,
                {
                    timeout: 30_000,
                },
            );
            await waitForToastsToClear(page);

            await page
                .getByRole('button', { name: 'Dispatch', exact: true })
                .click();
            await certifyViewports(page, 'main-challan-dispatch');
            await dismiss(page);
            await page
                .getByRole('button', { name: 'Cancel Main Challan' })
                .click();
            await certifyViewports(page, 'main-challan-cancel');
            await confirm(page, 'Released by confirmation certification');
        });

        await test.step('Dispatched challan inward and cancel reviews', async () => {
            await page.goto(challanPath);
            await page
                .getByRole('button', { name: 'Dispatch', exact: true })
                .click();
            await confirm(page);
            await waitForToastsToClear(page);

            await page.getByRole('button', { name: 'Create Inward' }).click();
            await certifyViewports(page, 'challan-create-inward');
            await dismiss(page);
            await page.getByRole('button', { name: 'Cancel Challan' }).click();
            await certifyViewports(page, 'challan-cancel-dispatched');
            await dismiss(page);

            await page.getByRole('link', { name: 'Inward Entry' }).click();
            const packages = page.locator(
                'table tbody input[type="number"][step="1"]',
            );
            await expect(packages.first()).toBeVisible({ timeout: 20_000 });
            await packages.first().fill('99');
            await page
                .getByRole('button', { name: 'Review Inward Entry' })
                .click();
            await expect(
                dialog.getByTestId('inward-over-received'),
            ).toBeVisible();
            await expect(
                dialog.getByTestId('confirmation-confirm'),
            ).toBeDisabled();
            await certifyViewports(page, 'inward-over-received-blocked');
            await dismiss(page);
            await packages.first().fill('5');
            await page
                .getByRole('button', { name: 'Review Inward Entry' })
                .click();
            await certifyViewports(page, 'inward-create');
            await confirm(page);
            await expect(page).toHaveURL(
                /\/partload\/inwards\/(?!create)[^/]+$/,
                {
                    timeout: 30_000,
                },
            );
        });

        await test.step('Delivery receipt create, edit and delete reviews', async () => {
            await page.goto('/partload/pending-delivery');
            const pendingRow = (lrNumber: string) =>
                page
                    .locator('table tbody tr')
                    .filter({ hasText: lrNumber })
                    .first();

            await pendingRow(lrNumbers[1])
                .getByRole('link', { name: /Delivery|DR|Create/i })
                .first()
                .click();
            await page.locator('#payment_mode').selectOption('cash');
            await selectOptionAt(page, '#bank_cash_account_id', 0);
            await page.locator('#handling_charge').fill('1234567.5');
            await page
                .getByRole('button', { name: 'Review Delivery Receipt' })
                .click();
            await expect(
                dialog.getByTestId('delivery-receipt-summary'),
            ).toContainText('Collected');
            await certifyViewports(page, 'delivery-receipt-cash-large');
            await dismiss(page);
            await page.locator('#payment_mode').selectOption('due');
            await selectOptionAt(page, '#payment_due_from_party_id', 0);
            await page.locator('#handling_charge').fill('0');
            await page
                .getByRole('button', { name: 'Review Delivery Receipt' })
                .click();
            await confirm(page);
            await expect(page).toHaveURL(DELIVERY_RECEIPT_SHOW_URL, {
                timeout: 30_000,
            });

            await page.goto('/partload/pending-delivery');
            await pendingRow(lrNumbers[0])
                .getByRole('link', { name: /Delivery|DR|Create/i })
                .first()
                .click();
            await page.locator('#payment_mode').selectOption('due');
            await selectOptionAt(page, '#payment_due_from_party_id', 0);
            await page.locator('#delivery_charge').fill('850');
            await page
                .getByRole('button', { name: 'Review Delivery Receipt' })
                .click();
            await expect(
                dialog.getByTestId('delivery-receipt-summary'),
            ).toContainText('Outstanding (Due)');
            await certifyViewports(page, 'delivery-receipt-due');
            await confirm(page);
            await expect(page).toHaveURL(DELIVERY_RECEIPT_SHOW_URL, {
                timeout: 30_000,
            });
            await waitForToastsToClear(page);
            const receiptPath = page.url();

            await page.getByRole('link', { name: 'Edit', exact: true }).click();
            await page.locator('#delivery_charge').fill('1350');
            await page
                .locator('#edit_remark')
                .fill('Delivery charge corrected after unloading');
            await page
                .getByRole('button', { name: 'Review Delivery Receipt Update' })
                .click();
            await expect(
                dialog.getByTestId('change-comparison-table'),
            ).toBeVisible();
            await certifyViewports(page, 'delivery-receipt-edit-comparison');
            await dismiss(page);

            await page.goto(receiptPath);
            await page
                .getByRole('button', { name: 'Delete Delivery Receipt' })
                .click();
            await certifyViewports(page, 'delivery-receipt-delete');
            await dismiss(page);
        });

        await test.step('Invoice create, receipt and cancel reviews', async () => {
            await page.goto('/partload/invoices/create');
            const pick = (lrNumber: string) =>
                page.getByRole('checkbox', {
                    name: `Select ${lrNumber}`,
                    exact: true,
                });
            await expect(pick(lrNumbers[0])).toBeVisible({ timeout: 20_000 });
            await pick(lrNumbers[0]).check();
            await page
                .getByRole('button', { name: 'Review Partload Invoice' })
                .click();
            await expect(
                dialog.getByTestId('invoice-bilties-review'),
            ).toBeVisible();
            await certifyViewports(page, 'invoice-create-single');
            await dismiss(page);

            await pick(lrNumbers[1]).check();
            await page
                .getByRole('button', { name: 'Review Partload Invoice' })
                .click();
            await expect(
                dialog
                    .getByTestId('invoice-bilties-review')
                    .locator('tbody tr'),
            ).toHaveCount(2);
            await certifyViewports(page, 'invoice-create-multiple');
            await confirm(page);
            await expect(page).toHaveURL(
                /\/partload\/invoices\/(?!create)[^/]+$/,
                {
                    timeout: 30_000,
                },
            );
            await waitForToastsToClear(page);

            await page.locator('#amount_received').fill('1000');
            await page.locator('#tds_amount').fill('20');
            await selectOptionAt(page, '#bank_cash_account_id', 0);
            await page.getByRole('button', { name: 'Review Receipt' }).click();
            await expect(
                dialog.getByTestId('invoice-receipt-summary'),
            ).toBeVisible();
            await certifyViewports(page, 'invoice-receipt');
            await dismiss(page);

            await page.locator('#amount_received').fill('9999999');
            await page.getByRole('button', { name: 'Review Receipt' }).click();
            await expect(
                dialog.getByTestId('invoice-receipt-exceeds'),
            ).toBeVisible();
            await expect(
                dialog.getByTestId('confirmation-confirm'),
            ).toBeDisabled();
            await certifyViewports(page, 'invoice-receipt-exceeds-blocked');
            await dismiss(page);

            await page.getByRole('button', { name: 'Cancel Invoice' }).click();
            await expect(dialog).toHaveAttribute(
                'data-confirmation-tone',
                'cancel',
            );
            await certifyViewports(page, 'invoice-cancel');
            await confirm(page, 'Raised by confirmation certification');
        });
    });
});
