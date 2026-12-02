import { Head, router } from '@inertiajs/react';
import { AccountingBackAction } from '@/components/accounting/accounting-back-action';
import {
    AccountingReportExportActions,
    type AccountingReportExportUrls,
} from '@/components/accounting/accounting-report-export-actions';
import {
    AppIndexFilters,
    AppIndexListCard,
    AppIndexPage,
} from '@/components/app-index-page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatAmount } from '@/lib/display-format';

type Line = { ledger_id: string; ledger_name: string; amount: string };

type Props = {
    filters: {
        from_date: string;
        to_date: string;
        report_branch_id?: string;
        scope?: string;
    };
    branches?: Array<{ id: string; name: string }>;
    report: {
        income: Line[];
        expenses: Line[];
        total_income: string;
        total_expenses: string;
        total_direct_income?: string;
        total_direct_expense?: string;
        gross_profit?: string;
        net_profit: string;
    };
    urls: { index: string };
    export_urls: AccountingReportExportUrls;
};

export default function AccountingProfitAndLoss({
    filters,
    branches = [],
    report,
    urls,
    export_urls,
}: Props) {
    return (
        <>
            <Head title="Profit and Loss" />
            <AppIndexPage>
                <AppIndexListCard
                    title="Profit and Loss"
                    toolbar={
                        <>
                            <AccountingReportExportActions
                                exportUrls={export_urls}
                            />
                            <AccountingBackAction />
                        </>
                    }
                >
                    <AppIndexFilters
                        onSubmit={(event) => {
                            event.preventDefault();
                            const form = event.currentTarget;
                            router.get(
                                urls.index,
                                {
                                    from_date:
                                        (
                                            form.elements.namedItem(
                                                'from_date',
                                            ) as HTMLInputElement
                                        ).value || undefined,
                                    to_date:
                                        (
                                            form.elements.namedItem(
                                                'to_date',
                                            ) as HTMLInputElement
                                        ).value || undefined,
                                    report_branch_id:
                                        (
                                            form.elements.namedItem(
                                                'report_branch_id',
                                            ) as HTMLSelectElement | null
                                        )?.value || undefined,
                                    scope:
                                        (
                                            form.elements.namedItem(
                                                'report_branch_id',
                                            ) as HTMLSelectElement | null
                                        )?.value === ''
                                            ? 'company'
                                            : 'branch',
                                },
                                { preserveState: true },
                            );
                        }}
                    >
                        <div className="space-y-1">
                            <Label htmlFor="from_date">From</Label>
                            <Input
                                id="from_date"
                                name="from_date"
                                type="date"
                                defaultValue={filters.from_date}
                            />
                        </div>
                        <div className="space-y-1">
                            <Label htmlFor="to_date">To</Label>
                            <Input
                                id="to_date"
                                name="to_date"
                                type="date"
                                defaultValue={filters.to_date}
                            />
                        </div>
                        {branches.length > 0 ? (
                            <div className="space-y-1">
                                <Label htmlFor="report_branch_id">Branch</Label>
                                <select
                                    id="report_branch_id"
                                    name="report_branch_id"
                                    className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                                    defaultValue={
                                        filters.scope === 'company'
                                            ? ''
                                            : (filters.report_branch_id ?? '')
                                    }
                                >
                                    {branches.length > 1 ? (
                                        <option value="">
                                            All Branches (Company)
                                        </option>
                                    ) : null}
                                    {branches.map((b) => (
                                        <option key={b.id} value={b.id}>
                                            {b.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        ) : null}
                        <Button type="submit" variant="outline" size="sm">
                            Apply
                        </Button>
                    </AppIndexFilters>

                    <div className="grid gap-6 p-4 md:grid-cols-2">
                        <section className="min-w-0">
                            <h2 className="mb-2 text-sm font-semibold">
                                Income
                            </h2>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <tbody>
                                        {report.income.map((row) => (
                                            <tr
                                                key={row.ledger_id}
                                                className="border-b"
                                            >
                                                <td className="py-1.5 pr-3">
                                                    {row.ledger_name}
                                                </td>
                                                <td className="py-1.5 text-right whitespace-nowrap">
                                                    {formatAmount(row.amount)}
                                                </td>
                                            </tr>
                                        ))}
                                        <tr className="font-medium">
                                            <td className="py-2 pr-3">
                                                Total Income
                                            </td>
                                            <td className="py-2 text-right whitespace-nowrap">
                                                {formatAmount(
                                                    report.total_income,
                                                )}
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </section>
                        <section className="min-w-0">
                            <h2 className="mb-2 text-sm font-semibold">
                                Expenses
                            </h2>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <tbody>
                                        {report.expenses.map((row) => (
                                            <tr
                                                key={row.ledger_id}
                                                className="border-b"
                                            >
                                                <td className="py-1.5 pr-3">
                                                    {row.ledger_name}
                                                </td>
                                                <td className="py-1.5 text-right whitespace-nowrap">
                                                    {formatAmount(row.amount)}
                                                </td>
                                            </tr>
                                        ))}
                                        <tr className="font-medium">
                                            <td className="py-2 pr-3">
                                                Total Expenses
                                            </td>
                                            <td className="py-2 text-right whitespace-nowrap">
                                                {formatAmount(
                                                    report.total_expenses,
                                                )}
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    </div>
                    <div className="border-t px-4 py-3 text-sm font-semibold">
                        Net Profit / Loss: {formatAmount(report.net_profit)}
                    </div>
                </AppIndexListCard>
            </AppIndexPage>
        </>
    );
}
