import { Head, Link, router } from '@inertiajs/react';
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

type Props = {
    filters: { from_date: string; to_date: string };
    report: {
        opening_cash: string;
        receipts: string;
        payments: string;
        net_change: string;
        closing_cash: string;
        ledgers: Array<{
            ledger_id: string;
            ledger_name: string;
            opening: string;
            receipts: string;
            payments: string;
            closing: string;
            ledger_url: string;
        }>;
    };
    urls: { index: string };
    export_urls: AccountingReportExportUrls;
};

export default function AccountingCashFlow({
    filters,
    report,
    urls,
    export_urls,
}: Props) {
    return (
        <>
            <Head title="Cash Flow Statement" />
            <AppIndexPage>
                <AppIndexListCard
                    title="Cash Flow Statement"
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
                        <Button type="submit" size="sm" variant="outline">
                            Apply
                        </Button>
                    </AppIndexFilters>

                    <div className="mb-4 grid gap-3 border-b p-4 text-sm md:grid-cols-5">
                        <div>
                            <div className="text-xs text-muted-foreground">
                                Opening Cash/Bank
                            </div>
                            <div className="font-semibold">
                                {formatAmount(report.opening_cash)}
                            </div>
                        </div>
                        <div>
                            <div className="text-xs text-muted-foreground">
                                Receipts
                            </div>
                            <div className="font-semibold">
                                {formatAmount(report.receipts)}
                            </div>
                        </div>
                        <div>
                            <div className="text-xs text-muted-foreground">
                                Payments
                            </div>
                            <div className="font-semibold">
                                {formatAmount(report.payments)}
                            </div>
                        </div>
                        <div>
                            <div className="text-xs text-muted-foreground">
                                Net Change
                            </div>
                            <div className="font-semibold">
                                {formatAmount(report.net_change)}
                            </div>
                        </div>
                        <div>
                            <div className="text-xs text-muted-foreground">
                                Closing Cash/Bank
                            </div>
                            <div className="font-semibold">
                                {formatAmount(report.closing_cash)}
                            </div>
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[760px] text-left text-sm">
                            <thead className="border-b text-muted-foreground">
                                <tr>
                                    <th className="px-3 py-2 font-medium">
                                        Ledger
                                    </th>
                                    <th className="px-3 py-2 text-right font-medium">
                                        Opening
                                    </th>
                                    <th className="px-3 py-2 text-right font-medium">
                                        Receipts
                                    </th>
                                    <th className="px-3 py-2 text-right font-medium">
                                        Payments
                                    </th>
                                    <th className="px-3 py-2 text-right font-medium">
                                        Closing
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {report.ledgers.map((row) => (
                                    <tr
                                        key={row.ledger_id}
                                        className="border-b last:border-0"
                                    >
                                        <td className="px-3 py-2 font-medium">
                                            <Link
                                                href={row.ledger_url}
                                                className="text-primary underline-offset-2 hover:underline"
                                            >
                                                {row.ledger_name}
                                            </Link>
                                        </td>
                                        <td className="px-3 py-2 text-right tabular-nums">
                                            {formatAmount(row.opening)}
                                        </td>
                                        <td className="px-3 py-2 text-right tabular-nums">
                                            {formatAmount(row.receipts)}
                                        </td>
                                        <td className="px-3 py-2 text-right tabular-nums">
                                            {formatAmount(row.payments)}
                                        </td>
                                        <td className="px-3 py-2 text-right tabular-nums">
                                            {formatAmount(row.closing)}
                                        </td>
                                    </tr>
                                ))}
                                {report.ledgers.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={5}
                                            className="px-3 py-8 text-center text-muted-foreground"
                                        >
                                            No Cash or Bank ledgers found.
                                        </td>
                                    </tr>
                                ) : null}
                            </tbody>
                        </table>
                    </div>
                </AppIndexListCard>
            </AppIndexPage>
        </>
    );
}
