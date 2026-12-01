import { expect, test } from '@playwright/test';
import {
    loginAndEnterBrokerBranch,
    selectOptionAt,
} from '../fixtures/broker-workflow';
import { selectFirstOwnVehicle } from '../fixtures/ownfleet-workflow';

/**
 * Receipt Details first block must stay unchanged for the unified Broker/OwnFleet entry:
 * Bilty Number, Bilty Date, Billing Customer, Truck, Driver — then Trip Type after Own Vehicle.
 */
test.describe('OwnFleet Receipt Details layout', () => {
    test.beforeEach(() => {
        test.skip(
            process.env.E2E_REQUIRE_DEMO !== '1',
            'Set E2E_REQUIRE_DEMO=1 after LocalDemoWorkspaceSeeder.',
        );
    });

    test('keeps Receipt Details fields then reveals Trip Type for Own Vehicle', async ({
        page,
    }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width: 1440, height: 900 });
        await loginAndEnterBrokerBranch(page);
        await page.goto('/lorry-receipts/create');

        await expect(page.locator('#lr_number')).toBeVisible();
        await expect(page.locator('#lr_date')).toBeVisible();
        await expect(
            page.locator('#billing_customer_party_id-trigger'),
        ).toBeVisible();
        await expect(page.locator('#vehicle_id-trigger')).toBeVisible();

        await selectOptionAt(page, '#billing_customer_party_id', 0);
        await selectFirstOwnVehicle(page);

        await expect(page.getByTestId('trip-type-one_way')).toBeVisible();
        await expect(page.getByTestId('trip-type-round_trip')).toBeVisible();
        await expect(page.getByTestId('trip-type-multi_point')).toBeVisible();
        await expect(
            page.getByTestId('ownfleet-one-way-section'),
        ).toBeVisible();
        await expect(
            page.getByTestId('trip-start-date-from-bilty'),
        ).toBeVisible();
        await expect(page.locator('#trip_start_at')).toHaveCount(0);
        await expect(page.locator('input[type="datetime-local"]')).toHaveCount(
            0,
        );
        await page.getByTestId('trip-type-round_trip').click();
        await expect(
            page.getByTestId('ownfleet-round-trip-section'),
        ).toBeVisible();
    });
});
