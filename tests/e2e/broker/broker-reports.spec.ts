import { expect, test } from '@playwright/test';
import { loginAndEnterBrokerBranch } from '../fixtures/broker-workflow';

test.describe('Broker Operational Reports', () => {
    test.beforeEach(() => {
        test.skip(
            process.env.E2E_REQUIRE_DEMO !== '1',
            'Set E2E_REQUIRE_DEMO=1 after LocalDemoWorkspaceSeeder.',
        );
    });

    test('renders all 7 Broker report tabs and exports CSV at 1366x800', async ({
        page,
    }) => {
        test.setTimeout(180_000);
        await page.setViewportSize({ width: 1366, height: 800 });

        await loginAndEnterBrokerBranch(page);

        await page.goto('/broker/reports');
        await expect(
            page.getByText('Dispatch & Profitability Report'),
        ).toBeVisible();

        const tabs = [
            { key: 'transporter', heading: 'Transporter Payable Report' },
            { key: 'pending_memo', heading: 'Pending Memo / POD Report' },
            {
                key: 'pending_invoice',
                heading: 'Pending Invoice & Receivables Report',
            },
            {
                key: 'vouchers',
                heading:
                    'Voucher Disbursement Report (Bank / Cash / Pump / Advance)',
            },
            { key: 'tds', heading: 'Transporter TDS & Declaration Report' },
            {
                key: 'shortage_damage',
                heading: 'Shortage, Damage & Adjustments Report',
            },
            { key: 'dispatch', heading: 'Dispatch & Profitability Report' },
        ];

        for (const tab of tabs) {
            await page.getByTestId(`broker-report-tab-${tab.key}`).click();
            await expect(page.getByText(tab.heading)).toBeVisible();
        }

        const exportHref = await page
            .getByTestId('broker-report-export-csv')
            .getAttribute('href');
        expect(exportHref).toContain('/broker/reports/export?report=dispatch');

        await page.screenshot({
            path: 'storage/visual-certification/stage4-broker-reports.png',
            fullPage: false,
        });
    });
});
