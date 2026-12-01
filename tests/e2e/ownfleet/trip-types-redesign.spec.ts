import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import {
    loginAndEnterBrokerBranch,
    selectOptionAt,
} from '../fixtures/broker-workflow';
import {
    addDieselExpense,
    createTripInvoiceForLr,
    dispatchAndCompleteTrip,
    selectFirstOwnVehicle,
} from '../fixtures/ownfleet-workflow';

const SCREENSHOT_DIR = path.resolve(
    process.cwd(),
    'storage/visual-certification/ownfleet-trip-types',
);

function todayIsoDate(): string {
    return new Date().toISOString().slice(0, 10);
}

function addDaysIsoDate(days: number): string {
    const dt = new Date();
    dt.setDate(dt.getDate() + days);
    return dt.toISOString().slice(0, 10);
}

function shotPath(filename: string): string {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    return path.join(SCREENSHOT_DIR, filename);
}

/**
 * Release prior active Pending/In Progress trips on FREE/DEMO vehicles so
 * independent test cases always have free Own vehicles without disturbing PEND/RT/MP seeded demos.
 */
function releaseFreeDemoVehicles(): void {
    try {
        execSync(
            `php artisan tinker --execute '${[
                'use App\\Models\\Trip;',
                '$rows = Trip::query()->whereIn("status", ["pending","in_progress"])->whereNull("deleted_at")->with("vehicle")->get();',
                'foreach ($rows as $trip) {',
                '  $reg = (string) ($trip->vehicle?->registration_number ?? "");',
                '  if (!str_contains($reg, "FREE") && !str_contains($reg, "DEMO")) { continue; }',
                '  $trip->forceFill(["status" => "cancelled", "cancelled_at" => now(), "cancellation_remark" => "E2E trip-types release"])->save();',
                '}',
            ].join(' ')}'`,
            {
                cwd: process.cwd(),
                stdio: 'ignore',
                timeout: 60_000,
            },
        );
    } catch {
        // Best-effort cleanup
    }
}

function queryTinkerJson(phpBody: string): Record<string, unknown> {
    const raw = execSync(`php artisan tinker --execute '${phpBody}'`, {
        cwd: process.cwd(),
        encoding: 'utf8',
        timeout: 60_000,
    });
    const jsonLine = raw
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.startsWith('{') && line.endsWith('}'))
        .pop();
    if (!jsonLine) {
        throw new Error(`Expected JSON line from tinker, got:\n${raw}`);
    }
    return JSON.parse(jsonLine) as Record<string, unknown>;
}

async function selectVehicleByReg(page: Page, matcher: RegExp): Promise<void> {
    await page.locator('#vehicle_id-trigger').click();
    const listbox = page.getByRole('listbox');
    await expect(listbox).toBeVisible({ timeout: 10_000 });
    const opt = listbox.getByRole('option', { name: matcher }).first();
    await expect(opt).toBeVisible({ timeout: 10_000 });
    await opt.click();
    const switchBtn = page.getByRole('button', {
        name: 'Switch Truck',
        exact: true,
    });
    if (
        await switchBtn
            .waitFor({ state: 'visible', timeout: 1_000 })
            .then(() => true)
            .catch(() => false)
    ) {
        await switchBtn.click();
    }
}

async function selectStationByIndex(
    page: Page,
    selector: string,
    index: number,
): Promise<string> {
    const field = page.locator(selector);
    await expect(field).toBeVisible({ timeout: 10_000 });
    const opt = field.locator('option[value]:not([value=""])').nth(index);
    const value = await opt.getAttribute('value');
    if (!value) {
        throw new Error(`Missing station option index ${index} on ${selector}`);
    }
    await field.selectOption(value);
    return value;
}

async function selectPartyOption(
    page: Page,
    fieldId: string,
    matcher?: RegExp,
): Promise<void> {
    const trigger = page.locator(`#${fieldId}-trigger`);
    await expect(trigger).toBeVisible({ timeout: 10_000 });
    await trigger.click();
    const listbox = page.getByRole('listbox');
    await expect(listbox).toBeVisible({ timeout: 10_000 });
    const option = matcher
        ? listbox.getByRole('option', { name: matcher }).first()
        : listbox.getByRole('option').first();
    await expect(option).toBeVisible({ timeout: 10_000 });
    await option.click();
}

async function fillScheduleAndDieselPlanning(page: Page): Promise<void> {
    const tomorrow = addDaysIsoDate(1);

    await expect(page.getByTestId('trip-start-date-from-bilty')).toBeVisible();
    await page.locator('#trip_expected_end_at').fill(tomorrow);
    await page.locator('#expected_distance').fill('360');
    await page.locator('#planned_mileage_km_per_liter').fill('4.50');
    await expect(page.locator('#planned_diesel_liters')).toHaveValue('80.00');
    await page.locator('#diesel_rate_per_liter').fill('95');
    await expect(page.locator('#diesel_budget')).toHaveValue('7600.00');
    await page.locator('#planned_driver_advance').fill('3200');
    await page
        .locator('#planning_notes')
        .fill('E2E planned schedule and diesel estimates');
}

const CONFIRM_VIEWPORTS = [
    { width: 1280, height: 800, tag: '1280' },
    { width: 1366, height: 768, tag: '1366' },
    { width: 1440, height: 900, tag: '1440' },
    { width: 1920, height: 1080, tag: '1920' },
] as const;

async function assertDialogFitsViewport(page: Page): Promise<void> {
    const dialog = page.getByTestId('confirmation-dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await page.waitForFunction(
        () => {
            const el = document.querySelector(
                '[data-testid="confirmation-dialog"]',
            );
            return el !== null && getComputedStyle(el).opacity === '1';
        },
        null,
        { timeout: 5_000 },
    );
    const metrics = await dialog.evaluate((el) => {
        const scrollable = el.querySelector('.overflow-y-auto') ?? el;
        return {
            clientHeight: scrollable.clientHeight,
            scrollHeight: scrollable.scrollHeight,
            boxHeight: el.getBoundingClientRect().height,
            viewportHeight: window.innerHeight,
        };
    });
    expect(metrics.boxHeight).toBeLessThanOrEqual(metrics.viewportHeight);
    expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 48);
}

async function assertDialogAcrossViewports(
    page: Page,
    shotPrefix: string,
): Promise<void> {
    for (const viewport of CONFIRM_VIEWPORTS) {
        await page.setViewportSize({
            width: viewport.width,
            height: viewport.height,
        });
        await assertDialogFitsViewport(page);
        await page.screenshot({
            path: shotPath(`${shotPrefix}-${viewport.tag}.png`),
        });
    }
}

async function fillLoadedLeg(
    page: Page,
    index: number,
    values: {
        toStationIndex?: number;
        weight: string;
        rate: string;
        description: string;
        distance: string;
        rateType?: string;
    },
): Promise<void> {
    if (values.toStationIndex !== undefined) {
        await selectStationByIndex(
            page,
            `#leg_${index}_to_station`,
            values.toStationIndex,
        );
    }
    await page.locator(`#leg_${index}_actual_weight`).fill(values.weight);
    await page.locator(`#leg_${index}_charged_weight`).fill(values.weight);
    await page
        .locator(`#leg_${index}_rate_type`)
        .selectOption(values.rateType ?? 'fixed_amount');
    await page.locator(`#leg_${index}_freight_rate`).fill(values.rate);
    await page
        .locator(`input[name="route_legs[${index}][goods_description]"]`)
        .fill(values.description);
    await page
        .locator(`input[name="route_legs[${index}][distance_km]"]`)
        .fill(values.distance);
}

test.describe('OwnFleet Bilty Trip Types Redesign', () => {
    test.beforeEach(() => {
        test.skip(
            process.env.E2E_REQUIRE_DEMO !== '1',
            'Set E2E_REQUIRE_DEMO=1 after LocalDemoWorkspaceSeeder.',
        );
        releaseFreeDemoVehicles();
    });

    test('One Way create, substitute driver, planning calcs, confirmation viewport, edit, and DB verification', async ({
        page,
    }) => {
        test.setTimeout(180_000);
        const runId = Date.now().toString(36);
        const lrNumber = `OW-E2E-${runId}`;

        await page.setViewportSize({ width: 1440, height: 900 });
        await loginAndEnterBrokerBranch(page);
        await page.goto('/lorry-receipts/create');

        await page.locator('#lr_number').fill(lrNumber);
        await page.locator('#lr_date').fill(todayIsoDate());
        await selectOptionAt(page, '#billing_customer_party_id', 0);

        await selectVehicleByReg(page, /MH12DEMO2413/);

        await expect(page.getByText('Vehicle & Driver')).toBeVisible();
        await expect(page.getByText('Pay To')).toHaveCount(0);
        await expect(page.getByTestId('driver-primary-badge')).toBeVisible();
        await expect(page.getByTestId('trip-type-one_way')).toHaveAttribute(
            'aria-checked',
            'true',
        );

        // Select temporary substitute driver and verify non-permanent notice
        await selectPartyOption(page, 'driver_party_id', /Substitute/i);
        await expect(page.getByTestId('driver-substitute-badge')).toBeVisible();

        await expect(
            page.getByTestId('ownfleet-one-way-section'),
        ).toBeVisible();
        await expect(page.getByText('Open route')).toBeVisible();
        await expect(page.getByText('Final leg must return')).toHaveCount(0);
        await expect(page.getByTestId('round-trip-leg-1')).toHaveCount(0);
        await expect(page.locator('input[type="time"]')).toHaveCount(0);
        await expect(page.getByText('Start Time', { exact: true })).toHaveCount(
            0,
        );
        await expect(
            page.getByText('Expected End Time', { exact: true }),
        ).toHaveCount(0);
        await expect(page.getByText('No separate start time.')).toBeVisible();
        await expect(page.getByTestId('trip-start-date-from-bilty')).toHaveText(
            todayIsoDate(),
        );
        const laterDate = addDaysIsoDate(2);
        await page.locator('#lr_date').fill(laterDate);
        await expect(page.getByTestId('trip-start-date-from-bilty')).toHaveText(
            laterDate,
        );
        await page.locator('#trip_expected_end_at').fill(todayIsoDate());
        await expect(
            page.getByText('Expected end date cannot precede the Bilty Date.'),
        ).toBeVisible();
        await page.locator('#lr_date').fill(todayIsoDate());
        await page.locator('#trip_expected_end_at').fill('');
        await expect(
            page.getByText('Expected end date cannot precede the Bilty Date.'),
        ).toHaveCount(0);

        await selectStationByIndex(page, '#leg_0_from_station', 0);
        await selectStationByIndex(page, '#leg_0_to_station', 1);
        await selectOptionAt(
            page,
            'select[name="route_legs[0][goods_type_id]"]',
            0,
        );
        await selectOptionAt(
            page,
            'select[name="route_legs[0][package_type_id]"]',
            0,
        );
        await page.locator('#leg_0_actual_weight').fill('5');
        await page.locator('#leg_0_charged_weight').fill('5.5');
        await page
            .locator('#leg_0_rate_type')
            .selectOption('per_charged_weight');
        await page.locator('#leg_0_freight_rate').fill('3000');
        await page
            .locator('input[name="route_legs[0][goods_description]"]')
            .fill(`One Way Coils ${runId}`);
        await page
            .locator('input[name="route_legs[0][distance_km]"]')
            .fill('180');

        await fillScheduleAndDieselPlanning(page);

        await expect(page.getByText('16,500.00').first()).toBeVisible();
        await page.screenshot({
            path: shotPath('01-one-way-form-1440.png'),
            fullPage: true,
        });

        await page.getByRole('button', { name: 'Save Bilty' }).click();
        await expect(
            page
                .getByTestId('confirmation-dialog')
                .getByText('Confirm OwnFleet One Way Bilty'),
        ).toBeVisible();
        await assertDialogAcrossViewports(page, '02-one-way-confirm');

        await page
            .getByRole('button', { name: 'Confirm & Create', exact: true })
            .click();
        await expect(page).toHaveURL(/\/lorry-receipts\/[0-9a-f-]+$/, {
            timeout: 30_000,
        });

        const showUrl = page.url();
        const lrId = showUrl.split('/').pop()!;
        await expect(page.getByText('One Way').first()).toBeVisible();

        const dbCreated = queryTinkerJson(
            [
                'use App\\Models\\LorryReceipt, App\\Models\\Trip, App\\Models\\TripExpense;',
                `$lr = LorryReceipt::findOrFail("${lrId}");`,
                `$trip = Trip::findOrFail($lr->trip_id);`,
                'echo json_encode([',
                '  "trip_type" => $trip->trip_type,',
                '  "freight_total" => $lr->freight_total,',
                '  "diesel_budget" => $trip->diesel_budget,',
                '  "planned_driver_advance" => $trip->planned_driver_advance,',
                '  "expenses_count" => TripExpense::where("trip_id", $trip->id)->count(),',
                '  "is_sub" => $trip->substitute_driver_party_id !== null,',
                '  "primary_kept" => $trip->vehicle->primary_driver_party_id !== $trip->substitute_driver_party_id,',
                '])."\\n";',
            ].join(' '),
        );
        expect(dbCreated.trip_type).toBe('one_way');
        expect(dbCreated.freight_total).toBe('16500.00');
        expect(dbCreated.diesel_budget).toBe('7600.00');
        expect(dbCreated.planned_driver_advance).toBe('3200.00');
        expect(dbCreated.expenses_count).toBe(0);
        expect(dbCreated.is_sub).toBe(true);
        expect(dbCreated.primary_kept).toBe(true);

        // Edit One Way: reset back to primary driver & increase charged weight to 6.000 MT
        await page.goto(`${showUrl}/edit`);
        await expect(page.getByTestId('trip-type-one_way')).toHaveAttribute(
            'aria-checked',
            'true',
        );
        await page.locator('#leg_0_charged_weight').fill('6');
        await page.getByRole('button', { name: 'Save Bilty' }).click();

        await expect(
            page
                .getByTestId('confirmation-dialog')
                .getByText('Confirm OwnFleet One Way Update'),
        ).toBeVisible();
        await assertDialogAcrossViewports(page, '03-one-way-edit-confirm');

        await page
            .getByRole('button', { name: 'Confirm & Update', exact: true })
            .click();
        await expect(page).toHaveURL(showUrl, { timeout: 30_000 });
        await expect(page.getByText('18,000.00').first()).toBeVisible();
    });

    test('Trip Type switch confirmation + Round Trip create (loaded return) + Print + Edit to intermediate stop', async ({
        page,
    }) => {
        test.setTimeout(180_000);
        const runId = Date.now().toString(36);
        const lrNumber = `RT-E2E-${runId}`;

        await page.setViewportSize({ width: 1440, height: 900 });
        await loginAndEnterBrokerBranch(page);
        await page.goto('/lorry-receipts/create');

        await page.locator('#lr_number').fill(lrNumber);
        await page.locator('#lr_date').fill(todayIsoDate());
        await selectOptionAt(page, '#billing_customer_party_id', 0);
        await selectFirstOwnVehicle(page);

        // Seed meaningful One Way route so Trip Type switch triggers confirmation guard
        await selectStationByIndex(page, '#leg_0_from_station', 0);
        await selectStationByIndex(page, '#leg_0_to_station', 1);
        await page.locator('#leg_0_actual_weight').fill('2');

        await page.getByTestId('trip-type-round_trip').click();
        await expect(
            page.getByRole('heading', { name: 'Switch Trip Type?' }),
        ).toBeVisible();
        await page
            .getByRole('button', { name: 'Switch Trip Type', exact: true })
            .click();

        await expect(
            page.getByTestId('ownfleet-round-trip-section'),
        ).toBeVisible();
        await expect(
            page.getByRole('heading', { name: 'Goods & Charges' }),
        ).toHaveCount(0);

        // Fill Leg 1 (From station already seeded -> station index 2)
        await selectStationByIndex(page, '#leg_0_to_station', 2);
        await page.locator('#leg_0_actual_weight').fill('4');
        await page.locator('#leg_0_charged_weight').fill('4');
        await page
            .locator('#leg_0_rate_type')
            .selectOption('per_charged_weight');
        await page.locator('#leg_0_freight_rate').fill('3000');
        await page
            .locator('input[name="route_legs[0][goods_description]"]')
            .fill(`Outward RT ${runId}`);
        await page
            .locator('input[name="route_legs[0][distance_km]"]')
            .fill('160');

        // Make Leg 2 a loaded return (uncheck empty toggle; return destination auto-closed to origin)
        await page.getByTestId('round-trip-leg-1-empty-toggle').uncheck();
        await page.locator('#leg_1_actual_weight').fill('2.5');
        await page.locator('#leg_1_charged_weight').fill('2.5');
        await page
            .locator('#leg_1_rate_type')
            .selectOption('per_charged_weight');
        await page.locator('#leg_1_freight_rate').fill('2800');
        await page
            .locator('input[name="route_legs[1][goods_description]"]')
            .fill(`Return RT ${runId}`);
        await page
            .locator('input[name="route_legs[1][distance_km]"]')
            .fill('160');

        await expect(page.getByText('Closed Round Trip')).toBeVisible();
        await fillScheduleAndDieselPlanning(page);

        await page.screenshot({
            path: shotPath('04-round-trip-form-1440.png'),
            fullPage: true,
        });

        await page.getByRole('button', { name: 'Save Bilty' }).click();
        await expect(
            page
                .getByTestId('confirmation-dialog')
                .getByText('Confirm OwnFleet Round Trip Bilty'),
        ).toBeVisible();
        await assertDialogAcrossViewports(page, '05-round-trip-confirm');

        await page
            .getByRole('button', { name: 'Confirm & Create', exact: true })
            .click();
        await expect(page).toHaveURL(/\/lorry-receipts\/[0-9a-f-]+$/, {
            timeout: 30_000,
        });

        const showUrl = page.url();
        await expect(
            page.getByText('Round Trip Route Legs', { exact: false }),
        ).toBeVisible();

        // Verify Print page displays Round Trip legs cleanly
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(`${showUrl}/print`);
        await expect(
            page.getByText('Round Trip Route Legs').first(),
        ).toBeVisible();
        await page.screenshot({
            path: shotPath('06-round-trip-print-1440.png'),
            fullPage: true,
        });

        // Edit Pending Round Trip: add intermediate stop (3 sequential closed-loop legs)
        await page.goto(`${showUrl}/edit`);
        await page.getByTestId('round-trip-add-stop').click();
        await expect(page.getByTestId('round-trip-leg-2')).toBeVisible();
        await selectStationByIndex(page, '#leg_1_to_station', 1);
        await page.locator('#leg_1_actual_weight').fill('3');
        await page.locator('#leg_1_charged_weight').fill('3');
        await page.locator('#leg_1_rate_type').selectOption('fixed_amount');
        await page.locator('#leg_1_freight_rate').fill('5000');

        await page.getByRole('button', { name: 'Save Bilty' }).click();
        await expect(
            page
                .getByTestId('confirmation-dialog')
                .getByText('Confirm OwnFleet Round Trip Update'),
        ).toBeVisible();
        await assertDialogAcrossViewports(page, '05b-round-trip-edit-confirm');
        await page
            .getByRole('button', { name: 'Confirm & Update', exact: true })
            .click();
        await expect(page).toHaveURL(showUrl, { timeout: 30_000 });
        await expect(page.getByText('12,000.00').first()).toBeVisible();
        await expect(page.getByText('5,000.00').first()).toBeVisible();
        await expect(page.getByText('7,000.00').first()).toBeVisible();
        await expect(page.getByText('Return leg').first()).toBeVisible();
    });

    test('Multi-Point N->N allocations, weight balance, Save & Manage Expenses, operational completion & invoice', async ({
        page,
    }) => {
        test.setTimeout(240_000);
        const runId = Date.now().toString(36);
        const lrNumber = `MP-E2E-${runId}`;

        await page.setViewportSize({ width: 1440, height: 900 });
        await loginAndEnterBrokerBranch(page);
        await page.goto('/lorry-receipts/create');

        await page.locator('#lr_number').fill(lrNumber);
        await page.locator('#lr_date').fill(todayIsoDate());
        await selectOptionAt(page, '#billing_customer_party_id', 0);
        await selectFirstOwnVehicle(page);

        await page.getByTestId('trip-type-multi_point').click();
        await expect(
            page.getByTestId('ownfleet-multi-point-section'),
        ).toBeVisible();

        // Pickup 1: 5 MT, Pickup 2: 3 MT
        await selectStationByIndex(page, '#mp_pickup_0_station', 0);
        await page.locator('#mp_pickup_0_weight').fill('5');
        await page
            .locator('input[name="multi_point_pickups[0][goods_description]"]')
            .fill('MP Pickup Coils');

        await page.getByTestId('mp-add-pickup').click();
        await selectStationByIndex(page, '#mp_pickup_1_station', 1);
        await page.locator('#mp_pickup_1_weight').fill('3');
        await page
            .locator('input[name="multi_point_pickups[1][goods_description]"]')
            .fill('MP Pickup Drums');

        // Drop 1: 3 MT from P001 + 3 MT from P002 -> check imbalance bar first!
        await selectStationByIndex(page, '#mp_drop_0_station', 2);
        await page.locator('#mp_alloc_0_0_actual_wt').fill('3');
        await page.locator('#mp_alloc_0_0_charged_wt').fill('3');
        await page.locator('#mp_alloc_0_0_rate').fill('9000');

        await page.getByTestId('mp-drop-0-add-alloc').click();
        const p2Option = page
            .locator('#mp_alloc_0_1_pickup option[value]:not([value=""])')
            .filter({ hasText: /P002/ })
            .first();
        if ((await p2Option.count()) > 0) {
            const p2Value = await p2Option.getAttribute('value');
            if (p2Value) {
                await page
                    .locator('#mp_alloc_0_1_pickup')
                    .selectOption(p2Value);
            }
        }
        await page.locator('#mp_alloc_0_1_actual_wt').fill('3');
        await page.locator('#mp_alloc_0_1_charged_wt').fill('3');
        await page.locator('#mp_alloc_0_1_rate').fill('8000');

        await expect(page.getByTestId('mp-balance-bar')).toContainText(
            'Remaining: 2.000 MT',
        );

        // Drop 2: Remaining 2 MT from P001 -> Balanced & 3 Bilties
        await page.getByTestId('mp-add-drop').click();
        await selectStationByIndex(page, '#mp_drop_1_station', 1);
        await page.locator('#mp_alloc_1_0_actual_wt').fill('2');
        await page.locator('#mp_alloc_1_0_charged_wt').fill('2');
        await page.locator('#mp_alloc_1_0_rate').fill('5000');

        await expect(page.getByTestId('mp-balance-bar')).toContainText(
            'Weight Balanced',
        );
        await expect(page.getByTestId('mp-balance-bar')).toContainText(
            'Generates 3 connected Bilties',
        );

        await fillScheduleAndDieselPlanning(page);
        await page.screenshot({
            path: shotPath('07-multi-point-form-1440.png'),
            fullPage: true,
        });

        await page.getByRole('button', { name: 'Save Bilty' }).click();
        await expect(
            page
                .getByTestId('confirmation-dialog')
                .getByText('Confirm OwnFleet Multi-Point Bilty'),
        ).toBeVisible();
        await assertDialogAcrossViewports(page, '08-multi-point-confirm');

        // Secondary action: Save & Manage Expenses -> lands directly on Trip Expenses
        await page
            .getByRole('button', {
                name: 'Save & Manage Expenses',
                exact: true,
            })
            .click();
        await expect(page).toHaveURL(/\/trips\/[0-9a-f-]+\/expenses$/, {
            timeout: 30_000,
        });

        await page.setViewportSize({ width: 1440, height: 900 });
        await expect(page.getByText('Multi-Point').first()).toBeVisible();
        await expect(page.getByText(`${lrNumber}-1`).first()).toBeVisible();
        await expect(page.getByText(`${lrNumber}-2`).first()).toBeVisible();
        await expect(page.getByText(`${lrNumber}-3`).first()).toBeVisible();
        await page.screenshot({
            path: shotPath('09-multi-point-trip-expenses-1440.png'),
            fullPage: true,
        });

        const expensesUrl = page.url();
        await page
            .getByRole('link', { name: `${lrNumber}-1` })
            .first()
            .click();
        await expect(page).toHaveURL(/\/lorry-receipts\/[0-9a-f-]+$/);
        await page.goto(`${page.url()}/edit`);
        await expect(page.getByTestId('trip-type-multi_point')).toHaveAttribute(
            'aria-checked',
            'true',
        );
        await page
            .locator('#planning_notes')
            .fill('E2E multi-point edit confirmation');
        await page.getByRole('button', { name: 'Save Bilty' }).click();
        await expect(
            page
                .getByTestId('confirmation-dialog')
                .getByText('Confirm OwnFleet Multi-Point Update'),
        ).toBeVisible();
        await assertDialogAcrossViewports(page, '08b-multi-point-edit-confirm');
        await page
            .getByRole('button', { name: 'Confirm & Update', exact: true })
            .click();
        await expect(page).toHaveURL(/\/lorry-receipts\/[0-9a-f-]+$/, {
            timeout: 30_000,
        });
        await page.goto(expensesUrl);
        await expect(page).toHaveURL(expensesUrl);

        // Add diesel expense -> Dispatch & Complete Trip -> Invoice lead Bilty
        await addDieselExpense(page);
        await dispatchAndCompleteTrip(page, '18400', '18760');
        const invoiceNumber = await createTripInvoiceForLr(
            page,
            `${lrNumber}-1`,
            'MP Pickup Coils',
        );
        expect(invoiceNumber.length).toBeGreaterThan(0);

        // Verify Unified Bilty Register & Bilty Show surface Multi-Point connectedness
        await page.goto(`/lorry-receipts?q=${encodeURIComponent(lrNumber)}`);
        await expect(page.getByText('Multi-Point').first()).toBeVisible();
        await page.screenshot({
            path: shotPath('10-bilty-register-multi-point-1440.png'),
            fullPage: true,
        });

        await page
            .getByRole('link', { name: `${lrNumber}-1` })
            .first()
            .click();
        await expect(page).toHaveURL(/\/lorry-receipts\/[0-9a-f-]+$/);
        await expect(
            page.getByText('Connected Trip Bilties', { exact: false }),
        ).toBeVisible();
        await expect(page.getByText('Invoiced').first()).toBeVisible();
        await page.screenshot({
            path: shotPath('11-multi-point-bilty-show-1440.png'),
            fullPage: true,
        });
    });

    test('One Way intermediate stops stay open, and Round Trip locks the return while billing another customer', async ({
        page,
    }) => {
        test.setTimeout(300_000);
        const runId = Date.now().toString(36);

        await page.setViewportSize({ width: 1440, height: 900 });
        await loginAndEnterBrokerBranch(page);
        await page.goto('/lorry-receipts/create');

        await page.locator('#lr_number').fill(`OW-STOP-${runId}`);
        await page.locator('#lr_date').fill(todayIsoDate());
        await selectOptionAt(page, '#billing_customer_party_id', 0);
        await selectVehicleByReg(page, /MH12DEMO2413/);
        await expect(
            page.getByTestId('ownfleet-one-way-section'),
        ).toBeVisible();

        await selectStationByIndex(page, '#leg_0_from_station', 0);
        await selectStationByIndex(page, '#leg_0_to_station', 1);
        const origin = await page.locator('#leg_0_from_station').inputValue();
        await page.locator('#leg_0_actual_weight').fill('2');

        await page.getByTestId('trip-type-round_trip').click();
        await expect(
            page.getByRole('heading', { name: 'Switch Trip Type?' }),
        ).toBeVisible();
        await page
            .getByRole('button', {
                name: 'Keep Current Trip Type',
                exact: true,
            })
            .click();
        await expect(page.getByTestId('trip-type-one_way')).toHaveAttribute(
            'aria-checked',
            'true',
        );
        await expect(page.locator('#leg_0_from_station')).toHaveValue(origin);
        await expect(
            page.getByTestId('ownfleet-round-trip-section'),
        ).toHaveCount(0);

        await page.getByTestId('round-trip-add-stop').click();
        await page.getByTestId('round-trip-add-stop').click();
        await expect(page.getByTestId('round-trip-leg-2')).toBeVisible();
        await fillLoadedLeg(page, 0, {
            weight: '2',
            rate: '1000',
            description: `Stop coils ${runId}`,
            distance: '80',
        });
        await fillLoadedLeg(page, 1, {
            toStationIndex: 2,
            weight: '1.5',
            rate: '1200',
            description: `Stop drums ${runId}`,
            distance: '90',
        });
        await fillLoadedLeg(page, 2, {
            toStationIndex: 1,
            weight: '1',
            rate: '900',
            description: `Stop final ${runId}`,
            distance: '70',
        });
        await expect(page.locator('#leg_2_to_station')).toBeEnabled();
        await expect(page.getByText('Open route')).toBeVisible();
        await expect(page.getByText('Final leg must return')).toHaveCount(0);
        await expect(page.getByText('Closed Round Trip')).toHaveCount(0);

        await fillScheduleAndDieselPlanning(page);
        await page.screenshot({
            path: shotPath('12-one-way-stops-form-1440.png'),
            fullPage: true,
        });
        await page.getByRole('button', { name: 'Save Bilty' }).click();
        await expect(
            page
                .getByTestId('confirmation-dialog')
                .getByText('Confirm OwnFleet One Way Bilty'),
        ).toBeVisible();
        await expect(page.getByText('3 segments · 1 Bilty')).toBeVisible();
        await assertDialogAcrossViewports(page, '13-one-way-stops-confirm');
        await page
            .getByRole('button', { name: 'Confirm & Create', exact: true })
            .click();
        await expect(page).toHaveURL(/\/lorry-receipts\/[0-9a-f-]+$/, {
            timeout: 30_000,
        });
        const oneWayId = page.url().split('/').pop()!;
        const oneWayDb = queryTinkerJson(
            [
                'use App\\Models\\LorryReceipt, App\\Models\\Trip, App\\Models\\TripRouteLeg;',
                `$lr = LorryReceipt::findOrFail("${oneWayId}");`,
                `$trip = Trip::findOrFail($lr->trip_id);`,
                `$legs = TripRouteLeg::query()->where("trip_id", $trip->id)->orderBy("sequence_no")->get();`,
                'echo json_encode([',
                '  "trip_type" => $trip->trip_type,',
                '  "legs" => $legs->count(),',
                '  "open" => (string) $legs->first()->from_station_id !== (string) $legs->last()->to_station_id,',
                '  "freight_total" => $lr->freight_total,',
                '])."\\n";',
            ].join(' '),
        );
        expect(oneWayDb.trip_type).toBe('one_way');
        expect(oneWayDb.legs).toBe(3);
        expect(oneWayDb.open).toBe(true);
        expect(oneWayDb.freight_total).toBe('3100.00');

        await page.goto('/lorry-receipts/create');
        await page.locator('#lr_number').fill(`RT-STOP-${runId}`);
        await page.locator('#lr_date').fill(todayIsoDate());
        await selectOptionAt(page, '#billing_customer_party_id', 0);
        await selectFirstOwnVehicle(page);
        await page.getByTestId('trip-type-round_trip').click();
        await expect(
            page.getByTestId('ownfleet-round-trip-section'),
        ).toBeVisible();
        await selectStationByIndex(page, '#leg_0_from_station', 0);
        await selectStationByIndex(page, '#leg_0_to_station', 1);
        const roundOrigin = await page
            .locator('#leg_0_from_station')
            .inputValue();
        await expect(page.locator('#leg_1_to_station')).toBeDisabled();
        await expect(page.locator('#leg_1_to_station')).toHaveValue(
            roundOrigin,
        );
        await expect(page.getByText('Closed Round Trip')).toBeVisible();
        await page.screenshot({
            path: shotPath('14-round-trip-locked-return-1440.png'),
            fullPage: true,
        });

        await page.getByTestId('round-trip-add-stop').click();
        await expect(page.getByTestId('round-trip-leg-2')).toBeVisible();
        await selectStationByIndex(page, '#leg_1_to_station', 2);
        await expect(page.locator('#leg_2_to_station')).toBeDisabled();
        await expect(page.locator('#leg_2_to_station')).toHaveValue(
            roundOrigin,
        );
        await fillLoadedLeg(page, 0, {
            weight: '3',
            rate: '4000',
            description: `Outward ${runId}`,
            distance: '120',
        });
        await fillLoadedLeg(page, 1, {
            weight: '2',
            rate: '2500',
            description: `Mid customer ${runId}`,
            distance: '80',
        });
        await selectPartyOption(
            page,
            'leg_1_billing_customer',
            /Return Customer/i,
        );
        await expect(
            page.getByTestId('round-trip-segment-1-billing-customer'),
        ).not.toContainText('Same as Receipt Details');

        await fillScheduleAndDieselPlanning(page);
        await page.screenshot({
            path: shotPath('15-round-trip-segment-customer-1440.png'),
            fullPage: true,
        });
        await page.getByRole('button', { name: 'Save Bilty' }).click();
        await expect(
            page
                .getByTestId('confirmation-dialog')
                .getByText('Confirm OwnFleet Round Trip Bilty'),
        ).toBeVisible();
        await assertDialogAcrossViewports(
            page,
            '16-round-trip-segment-confirm',
        );
        await page
            .getByRole('button', { name: 'Confirm & Create', exact: true })
            .click();
        await expect(page).toHaveURL(/\/lorry-receipts\/[0-9a-f-]+$/, {
            timeout: 30_000,
        });
        const roundId = page.url().split('/').pop()!;
        const roundDb = queryTinkerJson(
            [
                'use App\\Models\\LorryReceipt, App\\Models\\Trip, App\\Models\\TripRouteLeg;',
                `$lr = LorryReceipt::findOrFail("${roundId}");`,
                `$trip = Trip::findOrFail($lr->trip_id);`,
                `$legs = TripRouteLeg::query()->where("trip_id", $trip->id)->orderBy("sequence_no")->get();`,
                '$customers = App\\Models\\LorryReceipt::query()->where("trip_id", $trip->id)->whereNull("deleted_at")->pluck("billing_customer_party_id")->filter()->unique();',
                '$different = $customers->count() > 1;',
                'echo json_encode([',
                '  "trip_type" => $trip->trip_type,',
                '  "legs" => $legs->count(),',
                '  "closed" => (string) $legs->first()->from_station_id === (string) $legs->last()->to_station_id,',
                '  "different_customer" => $different,',
                '])."\\n";',
            ].join(' '),
        );
        expect(roundDb.trip_type).toBe('round_trip');
        expect(roundDb.legs).toBe(3);
        expect(roundDb.closed).toBe(true);
        expect(roundDb.different_customer).toBe(true);

        await page.goto(`${page.url()}/edit`);
        await page
            .locator('#planning_notes')
            .fill('E2E round trip segment edit');
        await page.getByRole('button', { name: 'Save Bilty' }).click();
        await expect(
            page
                .getByTestId('confirmation-dialog')
                .getByText('Confirm OwnFleet Round Trip Update'),
        ).toBeVisible();
        await assertDialogAcrossViewports(page, '17-round-trip-segment-edit');
        await page
            .getByRole('button', { name: 'Back to Edit', exact: true })
            .click();
    });
});
