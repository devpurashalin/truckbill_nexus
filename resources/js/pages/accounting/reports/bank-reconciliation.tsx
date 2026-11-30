import { Head, router } from '@inertiajs/react';
import { AccountingBackAction } from '@/components/accounting/accounting-back-action';
import {
    AppIndexFilters,
    AppIndexListCard,
    AppIndexPage,
} from '@/components/app-index-page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatAmount } from '@/lib/display-format';

type BrsRow = {
    line_id: string;
    voucher_id: string;
    date: string;
    voucher_number: string;
    voucher_type: string;
    particulars: string;
    debit: string;
    credit: string;
    reconciliation_date: string | null;
};

type Props = {
    filters: {
        ledger_id: string;
        from_date: string;
        to_date: string;
        status: string;
    };
    bankLedgers: Array<{ id: string; name: string }>;
    reconciliation: {
        ledger_id: string;
        ledger_name: string;
        book_balance: string;
        uncleared_debits: string;
        uncleared_credits: string;
        bank_balance: string;
        rows: BrsRow[];
    };
    urls: { index: string; clear: string };
};

export default function AccountingBankReconciliation({
    filters,
    bankLedgers,
    reconciliation,
    urls,
}: Props) {
    return (
        <>
            <Head title="Bank Reconciliation Statement (BRS)" />
            <AppIndexPage>
                <AppIndexListCard
                    title={`Bank Reconciliation Statement (BRS) · ${reconciliation.ledger_name}`}
                    toolbar={<AccountingBackAction />}
                >
                    <AppIndexFilters
                        onSubmit={(event) => {
                            event.preventDefault();
                            const form = event.currentTarget;
                            router.get(
                                urls.index,
                                {
                                    ledger_id:
                                        (
                                            form.elements.namedItem(
                                                'ledger_id',
                                            ) as HTMLSelectElement
                                        ).value || undefined,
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
                                    status:
                                        (
                                            form.elements.namedItem(
                                                'status',
                                            ) as HTMLSelectElement
                                        ).value || undefined,
                                },
                                { preserveState: true },
                            );
                        }}
                    >
                        <div className="space-y-1">
                            <Label htmlFor="ledger_id">Bank Ledger</Label>
                            <select
                                id="ledger_id"
                                name="ledger_id"
                                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                                defaultValue={filters.ledger_id}
                            >
                                {bankLedgers.map((l) => (
                                    <option key={l.id} value={l.id}>
                                        {l.name}
                                    </option>
                                ))}
                            </select>
                        </div>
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
                        <div className="space-y-1">
                            <Label htmlFor="status">Status</Label>
                            <select
                                id="status"
                                name="status"
                                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                                defaultValue={filters.status}
                            >
                                <option value="all">All</option>
                                <option value="uncleared">Uncleared</option>
                                <option value="cleared">Cleared</option>
                            </select>
                        </div>
                        <Button type="submit" variant="outline" size="sm">
                            Apply
                        </Button>
                    </AppIndexFilters>

                    <div className="grid gap-3 border-b p-4 text-sm md:grid-cols-4">
                        <div>
                            <div className="text-xs text-muted-foreground">
                                Balance as per Books
                            </div>
                            <div className="font-semibold">
                                {formatAmount(reconciliation.book_balance)}
                            </div>
                        </div>
                        <div>
                            <div className="text-xs text-muted-foreground">
                                Uncleared Receipts
                            </div>
                            <div className="font-semibold">
                                {formatAmount(reconciliation.uncleared_debits)}
                            </div>
                        </div>
                        <div>
                            <div className="text-xs text-muted-foreground">
                                Uncleared Payments
                            </div>
                            <div className="font-semibold">
                                {formatAmount(reconciliation.uncleared_credits)}
                            </div>
                        </div>
                        <div>
                            <div className="text-xs text-muted-foreground">
                                Balance as per Bank
                            </div>
                            <div className="font-semibold">
                                {formatAmount(reconciliation.bank_balance)}
                            </div>
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] text-left text-sm">
                            <thead className="border-b text-muted-foreground">
                                <tr>
                                    <th className="px-3 py-2 font-medium">
                                        Date
                                    </th>
                                    <th className="px-3 py-2 font-medium">
                                        Voucher
                                    </th>
                                    <th className="px-3 py-2 font-medium">
                                        Particulars
                                    </th>
                                    <th className="px-3 py-2 font-medium">
                                        Debit
                                    </th>
                                    <th className="px-3 py-2 font-medium">
                                        Credit
                                    </th>
                                    <th className="px-3 py-2 font-medium">
                                        Bank Date
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {reconciliation.rows.map((row) => (
                                    <tr
                                        key={row.line_id}
                                        className="border-b last:border-0"
                                    >
                                        <td className="px-3 py-2">
                                            {row.date}
                                        </td>
                                        <td className="px-3 py-2">
                                            {row.voucher_number}
                                        </td>
                                        <td className="px-3 py-2">
                                            {row.particulars}
                                        </td>
                                        <td className="px-3 py-2">
                                            {formatAmount(row.debit)}
                                        </td>
                                        <td className="px-3 py-2">
                                            {formatAmount(row.credit)}
                                        </td>
                                        <td className="px-3 py-2">
                                            {row.reconciliation_date ??
                                                'Uncleared'}
                                        </td>
                                    </tr>
                                ))}
                                {reconciliation.rows.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-3 py-8 text-center text-muted-foreground"
                                        >
                                            No bank transactions in this period.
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
