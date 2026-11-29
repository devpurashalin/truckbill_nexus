import { expect, test } from '@playwright/test';
import {
    createLinkedBiltyHires,
    createLinkedBiltyViaUi,
    editLinkedBiltyViaUi,
    linkedBiltyScreenshot,
    loginAndEnterBrokerBranch,
    recordCombinedPaymentFromGoodHires,
} from '../fixtures/broker-workflow';

test.describe('Broker Linked Bilty', () => {
    test.beforeEach(() => {
        test.skip(
            process.env.E2E_REQUIRE_DEMO !== '1',
            'Set E2E_REQUIRE_DEMO=1 after LocalDemoWorkspaceSeeder.',
        );
    });

    test('journey — create Linked Bilty → edit → hires → Combined Payment', async ({
        page,
    }) => {
        test.setTimeout(300_000);
        await page.setViewportSize({ width: 1440, height: 900 });

        await loginAndEnterBrokerBranch(page);

        const linked = await createLinkedBiltyViaUi(page, ['6000', '4000']);
        expect(linked.groupNumber.length).toBeGreaterThan(0);
        await expect(page.getByTestId('linked-bilty-member-row')).toHaveCount(
            2,
        );

        await editLinkedBiltyViaUi(page, linked);
        await linkedBiltyScreenshot(page, '05-linked-bilty-group-view');

        await page.goto('/lorry-receipts');
        await expect(page.getByTestId('lr-linked-badge').first()).toBeVisible();
        await linkedBiltyScreenshot(page, '05b-bilty-register');

        await createLinkedBiltyHires(page, linked, 2);
        await recordCombinedPaymentFromGoodHires(page, linked, '1500');
    });
});
