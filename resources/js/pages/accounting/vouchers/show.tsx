import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import { AccountingVoucherReversalDialog } from '@/components/accounting/accounting-confirmation-dialogs';
import { AccountingBackAction } from '@/components/accounting/accounting-back-action';
import { AppIndexListCard, AppIndexPage } from '@/components/app-index-page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatAmount } from '@/lib/display-format';

type Props = {
    voucher: {
        id?: string;
        voucher_number: string;
        voucher_date: string | null;
        voucher_type_label: string;
        status?: string;
        narration: string | null;
        total_debit: string;
        total_credit: string;
        source_document?: {
            type: string;
            id: string;
            label: string;
            purpose: string;
            url: string | null;
        } | null;
        lines: Array<{
            ledger_name: string | null;
            debit_amount: string;
            credit_amount: string;
            narration: string | null;
        }>;
    };
    permissions?: {
        can_reverse?: boolean;
    };
    urls: { index: string; reverse?: string };
};

export default function AccountingVoucherShow({
    voucher,
    permissions,
    urls,
}: Props) {
    const [reverseOpen, setReverseOpen] = useState(false);
    const [reversing, setReversing] = useState(false);
    const [reverseErrors, setReverseErrors] = useState<string[]>([]);

    const submitReverse = (reason: string) => {
        if (!urls.reverse) {
            return;
        }
        router.post(
            urls.reverse,
            { reason },
            {
                preserveScroll: true,
                onStart: () => setReversing(true),
                onFinish: () => setReversing(false),
                onSuccess: () => setReverseOpen(false),
                onError: (errors) =>
                    setReverseErrors([...new Set(Object.values(errors))]),
            },
        );
    };

    return (
        <>
            <Head title={`Voucher ${voucher.voucher_number}`} />
            <AppIndexPage>
                <AppIndexListCard
                    title={`${voucher.voucher_type_label} ${voucher.voucher_number}`}
                    toolbar={
                        <div className="flex flex-wrap items-center gap-2">
                            {voucher.status ? (
                                <Badge variant="outline">
                                    {voucher.status}
                                </Badge>
                            ) : null}
                            <AccountingBackAction
                                href={urls.index}
                                label="Back to Day Book"
                            />
                        </div>
                    }
                >
                    <div className="grid gap-3 p-4 md:grid-cols-3">
                        <div>
                            <div className="text-xs text-muted-foreground">
                                Date
                            </div>
                            <div className="font-medium">
                                {voucher.voucher_date}
                            </div>
                        </div>
                        <div>
                            <div className="text-xs text-muted-foreground">
                                Totals
                            </div>
                            <div className="font-medium">
                                Dr {formatAmount(voucher.total_debit)} / Cr{' '}
                                {formatAmount(voucher.total_credit)}
                            </div>
                        </div>
                        <div>
                            <div className="text-xs text-muted-foreground">
                                Narration
                            </div>
                            <div className="font-medium">
                                {voucher.narration || '—'}
                            </div>
                        </div>
                    </div>

                    {voucher.source_document ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/20 px-4 py-3 text-sm">
                            <div>
                                <span className="text-muted-foreground">
                                    Source Document (
                                    {voucher.source_document.purpose}):{' '}
                                </span>
                                <span className="font-medium">
                                    {voucher.source_document.label}
                                </span>
                            </div>
                            {voucher.source_document.url ? (
                                <Button asChild variant="outline" size="sm">
                                    <Link href={voucher.source_document.url}>
                                        Open Source
                                    </Link>
                                </Button>
                            ) : null}
                        </div>
                    ) : null}

                    <div className="overflow-x-auto border-t">
                        <table className="w-full min-w-[640px] text-left text-sm">
                            <thead className="border-b text-muted-foreground">
                                <tr>
                                    <th className="px-3 py-2 font-medium">
                                        Ledger
                                    </th>
                                    <th className="px-3 py-2 font-medium">
                                        Debit
                                    </th>
                                    <th className="px-3 py-2 font-medium">
                                        Credit
                                    </th>
                                    <th className="px-3 py-2 font-medium">
                                        Narration
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {voucher.lines.map((line, index) => (
                                    <tr
                                        key={index}
                                        className="border-b last:border-0"
                                    >
                                        <td className="px-3 py-2 font-medium">
                                            {line.ledger_name}
                                        </td>
                                        <td className="px-3 py-2">
                                            {formatAmount(line.debit_amount)}
                                        </td>
                                        <td className="px-3 py-2">
                                            {formatAmount(line.credit_amount)}
                                        </td>
                                        <td className="px-3 py-2">
                                            {line.narration}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {permissions?.can_reverse && urls.reverse ? (
                        <div className="border-t p-4">
                            <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                onClick={() => {
                                    setReverseErrors([]);
                                    setReverseOpen(true);
                                }}
                            >
                                Reverse Voucher
                            </Button>
                        </div>
                    ) : null}
                </AppIndexListCard>
            </AppIndexPage>

            {permissions?.can_reverse && urls.reverse ? (
                <AccountingVoucherReversalDialog
                    open={reverseOpen}
                    onOpenChange={setReverseOpen}
                    processing={reversing}
                    errors={reverseErrors}
                    target={{
                        voucherNumber: voucher.voucher_number,
                        voucherTypeLabel: voucher.voucher_type_label,
                        voucherDate: voucher.voucher_date,
                        narration: voucher.narration,
                        entries: voucher.lines.map((line) => ({
                            ledger: line.ledger_name ?? '—',
                            narration: line.narration,
                            debit: Number(line.debit_amount),
                            credit: Number(line.credit_amount),
                        })),
                    }}
                    onConfirm={submitReverse}
                />
            ) : null}
        </>
    );
}
