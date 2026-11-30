import { expect, type Locator, type Page } from '@playwright/test';

const SCREENSHOT_ROOT = 'storage/visual-certification/confirmations';
const softExpect = expect.configure({ soft: true });

export const CONFIRMATION_VIEWPORTS = [
    { width: 1280, height: 800 },
    { width: 1366, height: 768 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
] as const;

/**
 * Rules §49: screenshots the open confirmation at every certified resolution and asserts
 * standard-size dialogs fit without body scrolling. Restores the original viewport.
 */
export async function certifyConfirmation(
    page: Page,
    area: string,
    name: string,
): Promise<Locator> {
    const dialog = page.getByTestId('confirmation-dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    const original = page.viewportSize();
    const fullscreen =
        (await dialog.getAttribute('data-confirmation-size')) === 'fullscreen';

    for (const viewport of CONFIRMATION_VIEWPORTS) {
        await page.setViewportSize(viewport);
        await expect(dialog).toBeVisible();
        if (!fullscreen) {
            await softExpect
                .poll(
                    () =>
                        dialog
                            .locator('[data-confirmation-body]')
                            .evaluate(
                                (element) =>
                                    element.scrollHeight - element.clientHeight,
                            ),
                    {
                        message: `${name} body scrolls at ${viewport.width}x${viewport.height}`,
                        timeout: 3_000,
                    },
                )
                .toBeLessThanOrEqual(1);
        }
        await expect(
            page.locator('[data-searchable-combobox-panel]:visible'),
        ).toHaveCount(0);
        await page.screenshot({
            path: `${SCREENSHOT_ROOT}/${area}/${name}-${viewport.width}x${viewport.height}.png`,
            animations: 'disabled',
        });
    }

    if (original) {
        await page.setViewportSize(original);
    }

    return dialog;
}
