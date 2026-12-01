import { expect, type Locator, type Page } from '@playwright/test';

const SCREENSHOT_ROOT = 'storage/visual-certification/confirmations';
const softExpect = expect.configure({ soft: true });

export const CONFIRMATION_VIEWPORTS = [
    { width: 1280, height: 800 },
    { width: 1366, height: 768 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
] as const;

export type CertifyConfirmationOptions = {
    /** Screenshot directory relative to the project root. Defaults to `confirmations/{area}`. */
    directory?: string;
    /**
     * When set, overrides the fullscreen exemption. Paginated fullscreen reviews pass `false`;
     * a wide edit review that must fit passes `true`.
     */
    mustFit?: boolean;
};

/**
 * Rules §49: screenshots the open confirmation at every certified resolution and asserts
 * standard-size dialogs fit without body scrolling. Restores the original viewport.
 */
export async function certifyConfirmation(
    page: Page,
    area: string,
    name: string,
    options: CertifyConfirmationOptions = {},
): Promise<Locator> {
    const dialog = page.getByTestId('confirmation-dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    const original = page.viewportSize();
    const mustFit =
        options.mustFit ??
        (await dialog.getAttribute('data-confirmation-size')) !== 'fullscreen';
    const directory = options.directory ?? `${SCREENSHOT_ROOT}/${area}`;

    for (const viewport of CONFIRMATION_VIEWPORTS) {
        await page.setViewportSize(viewport);
        await expect(dialog).toBeVisible();
        if (mustFit) {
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
            const boxHeight = await dialog.evaluate(
                (element) => element.getBoundingClientRect().height,
            );
            softExpect(
                boxHeight,
                `${name} exceeds the viewport at ${viewport.width}x${viewport.height}`,
            ).toBeLessThanOrEqual(viewport.height);
        }
        await expect(
            page.locator('[data-searchable-combobox-panel]:visible'),
        ).toHaveCount(0);
        await page.screenshot({
            path: `${directory}/${name}-${viewport.width}x${viewport.height}.png`,
            animations: 'disabled',
        });
    }

    if (original) {
        await page.setViewportSize(original);
    }

    return dialog;
}
