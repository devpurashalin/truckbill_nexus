import { Head, Link, router } from '@inertiajs/react';
import { Ban, Eye, Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { AppIconAction } from '@/components/app-icon-action';
import {
    AppIndexFilters,
    AppIndexListCard,
    AppIndexPage,
} from '@/components/app-index-page';
import { TablePagination } from '@/components/table-pagination';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDisplayDate } from '@/lib/dates';
import { formatAmount, formatKgAsMt } from '@/lib/display-format';

type BiltyRow = {
    id: string;
    lr_number: string;
    lr_date: string | null;
    status: string;
    status_label: string;
    from_station_name: string | null;
    to_station_name: string | null;
    consignor_name: string | null;
    consignee_name: string | null;
    billing_customer_name: string | null;
    freight_payment_term: string | null;
    freight_payment_term_label: string | null;
    package_count_total: number;
    charged_weight_total: string;
    freight_total: string | null;
    additional_charges_total: string | null;
    net_amount: string | null;
    show_url: string;
    edit_url: string | null;
    print_url: string;
    cancel_url: string | null;
    destroy_url: string | null;
};

type Props = {
    filters: {
        q: string;
        status: string;
        from_date: string;
        to_date: string;
        consignor_party_id: string;
        consignee_party_id: string;
        freight_payment_term: string;
    };
    filterOptions: {
        consignors: Array<{ id: string; name: string }>;
        consignees: Array<{ id: string; name: string }>;
        paymentTerms: Array<{ value: string; label: string }>;
    };
    statusOptions: Array<{ value: string; label: string }>;
    permissions: {
        can_create: boolean;
        can_view_freight: boolean;
    };
    bilties: {
        data: BiltyRow[];
        meta: {
            current_page: number;
            last_page: number;
            total: number;
            per_page: number;
        };
    };
    urls: {
        index: string;
        create: string;
        pending_loading: string;
        reports: string;
    };
};

export default function PartloadBiltiesIndex({
    filters,
    filterOptions,
    statusOptions,
    permissions,
    bilties,
    urls,
}: Props) {
    const [cancelTarget, setCancelTarget] = useState<BiltyRow | null>(null);
    const [cancelRemark, setCancelRemark] = useState('');
    const [deleteTarget, setDeleteTarget] = useState<BiltyRow | null>(null);
    const [deleteRemark, setDeleteRemark] = useState('');

    const submitCancel = () => {
        if (!cancelTarget?.cancel_url || cancelRemark.trim() === '') {
            return;
        }
        router.post(
            cancelTarget.cancel_url,
            { remark: cancelRemark.trim() },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setCancelTarget(null);
                    setCancelRemark('');
                },
            },
        );
    };

    const submitDelete = () => {
        if (!deleteTarget?.destroy_url || deleteRemark.trim().length < 3) {
            return;
        }
        router.delete(deleteTarget.destroy_url, {
            data: { remark: deleteRemark.trim() },
            preserveScroll: true,
            onSuccess: () => {
                setDeleteTarget(null);
                setDeleteRemark('');
            },
        });
    };

    return (
        <>
            <Head title="Partload Booking Register" />
            <AppIndexPage>
                <AppIndexListCard
                    title="Partload Booking Register (Bilties)"
                    toolbar={
                        <div className="flex flex-wrap items-center gap-2">
                            <Button asChild variant="outline" size="sm">
                                <Link href={urls.pending_loading}>
                                    Pending Loading
                                </Link>
                            </Button>
                            <Button asChild variant="outline" size="sm">
                                <Link href={urls.reports}>Reports</Link>
                            </Button>
                            {permissions.can_create ? (
                                <Button
                                    asChild
                                    size="sm"
                                    className="gap-1.5 bg-[#2FB36F] text-white hover:bg-[#279960]"
                                >
                                    <Link href={urls.create}>
                                        <Plus className="size-3.5" />
                                        Add Partload Bilty
                                    </Link>
                                </Button>
                            ) : null}
                        </div>
                    }
                >
                    <AppIndexFilters
                        onSubmit={(event) => {
                            event.preventDefault();
                            const form = event.currentTarget;
                            const val = (name: string) =>
                                (
                                    form.elements.namedItem(name) as
                                        | HTMLInputElement
                                        | HTMLSelectElement
                                        | null
                                )?.value ?? '';
                            router.get(
                                urls.index,
                                {
                                    q: val('q') || undefined,
                                    status: val('status') || undefined,
                                    from_date: val('from_date') || undefined,
                                    to_date: val('to_date') || undefined,
                                    consignor_party_id:
                                        val('consignor_party_id') || undefined,
                                    consignee_party_id:
                                        val('consignee_party_id') || undefined,
                                    freight_payment_term:
                                        val('freight_payment_term') ||
                                        undefined,
                                    all_dates:
                                        !val('from_date') && !val('to_date')
                                            ? '1'
                                            : undefined,
                                },
                                { preserveState: true },
                            );
                        }}
                    >
                        <div className="space-y-1">
                            <Label htmlFor="q">Search</Label>
                            <Input
                                id="q"
                                name="q"
                                defaultValue={filters.q}
                                placeholder="Bilty#, Party, Station"
                            />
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
                            <Label htmlFor="freight_payment_term">
                                Payment
                            </Label>
                            <select
                                id="freight_payment_term"
                                name="freight_payment_term"
                                defaultValue={filters.freight_payment_term}
                                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                            >
                                <option value="">All</option>
                                {filterOptions.paymentTerms.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="space-y-1">
                            <Label htmlFor="status">Status</Label>
                            <select
                                id="status"
                                name="status"
                                defaultValue={filters.status}
                                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                            >
                                <option value="">Active</option>
                                {statusOptions.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="space-y-1">
                            <Label htmlFor="consignor_party_id">
                                Consignor
                            </Label>
                            <select
                                id="consignor_party_id"
                                name="consignor_party_id"
                                defaultValue={filters.consignor_party_id}
                                className="h-9 max-w-[11rem] rounded-md border border-input bg-background px-2 text-sm"
                            >
                                <option value="">All</option>
                                {filterOptions.consignors.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="space-y-1">
                            <Label htmlFor="consignee_party_id">
                                Consignee
                            </Label>
                            <select
                                id="consignee_party_id"
                                name="consignee_party_id"
                                defaultValue={filters.consignee_party_id}
                                className="h-9 max-w-[11rem] rounded-md border border-input bg-background px-2 text-sm"
                            >
                                <option value="">All</option>
                                {filterOptions.consignees.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <Button type="submit" size="sm">
                            Apply
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                                router.get(urls.index, { all_dates: '1' })
                            }
                        >
                            Reset
                        </Button>
                    </AppIndexFilters>

                    <div className="overflow-x-auto border-t">
                        <table className="w-full min-w-[960px] text-left text-sm">
                            <thead className="border-b text-muted-foreground">
                                <tr>
                                    <th className="px-3 py-2 font-medium">
                                        Bilty No.
                                    </th>
                                    <th className="px-3 py-2 font-medium">
                                        Date
                                    </th>
                                    <th className="px-3 py-2 font-medium">
                                        Stations
                                    </th>
                                    <th className="px-3 py-2 font-medium">
                                        Consignor → Consignee
                                    </th>
                                    <th className="px-3 py-2 font-medium">
                                        Payment
                                    </th>
                                    <th className="px-3 py-2 text-right font-medium">
                                        Units / Wt
                                    </th>
                                    {permissions.can_view_freight ? (
                                        <th className="px-3 py-2 text-right font-medium">
                                            Net Amount
                                        </th>
                                    ) : null}
                                    <th className="px-3 py-2 font-medium">
                                        Status
                                    </th>
                                    <th className="px-3 py-2 text-right font-medium">
                                        Actions
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {bilties.data.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={9}
                                            className="px-4 py-8 text-center text-muted-foreground"
                                        >
                                            No Partload Bilties found for the
                                            selected filters.
                                        </td>
                                    </tr>
                                ) : (
                                    bilties.data.map((row) => (
                                        <tr
                                            key={row.id}
                                            className="border-b last:border-0 hover:bg-muted/30"
                                        >
                                            <td className="px-3 py-2 font-medium">
                                                <Link
                                                    href={row.show_url}
                                                    className="text-primary hover:underline"
                                                >
                                                    {row.lr_number}
                                                </Link>
                                            </td>
                                            <td className="px-3 py-2 whitespace-nowrap">
                                                {formatDisplayDate(row.lr_date)}
                                            </td>
                                            <td className="px-3 py-2">
                                                {row.from_station_name ?? '—'} →{' '}
                                                {row.to_station_name ?? '—'}
                                            </td>
                                            <td className="px-3 py-2">
                                                <div>
                                                    {row.consignor_name ?? '—'}{' '}
                                                    →{' '}
                                                    {row.consignee_name ?? '—'}
                                                </div>
                                                {row.billing_customer_name ? (
                                                    <div className="text-xs text-muted-foreground">
                                                        Bill:{' '}
                                                        {
                                                            row.billing_customer_name
                                                        }
                                                    </div>
                                                ) : null}
                                            </td>
                                            <td className="px-3 py-2">
                                                {row.freight_payment_term_label ??
                                                    '—'}
                                            </td>
                                            <td className="px-3 py-2 text-right whitespace-nowrap">
                                                {row.package_count_total} pkg ·{' '}
                                                {formatKgAsMt(
                                                    row.charged_weight_total,
                                                )}
                                            </td>
                                            {permissions.can_view_freight ? (
                                                <td className="px-3 py-2 text-right font-medium whitespace-nowrap">
                                                    {row.net_amount
                                                        ? formatAmount(
                                                              row.net_amount,
                                                          )
                                                        : '—'}
                                                </td>
                                            ) : null}
                                            <td className="px-3 py-2">
                                                {row.status_label}
                                            </td>
                                            <td className="px-3 py-2">
                                                <div className="flex items-center justify-end gap-1">
                                                    <AppIconAction
                                                        href={row.show_url}
                                                        label="View Bilty"
                                                        icon={Eye}
                                                    />
                                                    {row.edit_url ? (
                                                        <AppIconAction
                                                            href={row.edit_url}
                                                            label="Edit Bilty"
                                                            icon={Pencil}
                                                        />
                                                    ) : null}
                                                    <AppIconAction
                                                        href={row.print_url}
                                                        label="Print Bilty"
                                                        icon={Printer}
                                                    />
                                                    {row.cancel_url ? (
                                                        <AppIconAction
                                                            label="Cancel Bilty"
                                                            icon={Ban}
                                                            onClick={() =>
                                                                setCancelTarget(
                                                                    row,
                                                                )
                                                            }
                                                        />
                                                    ) : null}
                                                    {row.destroy_url ? (
                                                        <AppIconAction
                                                            label="Delete Bilty"
                                                            icon={Trash2}
                                                            variant="destructive"
                                                            onClick={() =>
                                                                setDeleteTarget(
                                                                    row,
                                                                )
                                                            }
                                                        />
                                                    ) : null}
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    <TablePagination
                        baseUrl={urls.index}
                        meta={bilties.meta}
                        query={{
                            q: filters.q || undefined,
                            status: filters.status || undefined,
                            from_date: filters.from_date || undefined,
                            to_date: filters.to_date || undefined,
                            consignor_party_id:
                                filters.consignor_party_id || undefined,
                            consignee_party_id:
                                filters.consignee_party_id || undefined,
                            freight_payment_term:
                                filters.freight_payment_term || undefined,
                        }}
                    />
                </AppIndexListCard>
            </AppIndexPage>

            <Dialog
                open={cancelTarget !== null}
                onOpenChange={(open) => {
                    if (!open) {
                        setCancelTarget(null);
                    }
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            Cancel Bilty {cancelTarget?.lr_number}
                        </DialogTitle>
                        <DialogDescription>
                            Enter a cancellation remark. Cancelled Bilties
                            cannot be loaded onto Challans.
                        </DialogDescription>
                    </DialogHeader>
                    <Input
                        value={cancelRemark}
                        onChange={(e) => setCancelRemark(e.target.value)}
                        placeholder="Cancellation reason"
                    />
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setCancelTarget(null)}
                        >
                            Close
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={submitCancel}
                            disabled={cancelRemark.trim() === ''}
                        >
                            Confirm Cancel
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={deleteTarget !== null}
                onOpenChange={(open) => {
                    if (!open) {
                        setDeleteTarget(null);
                    }
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            Delete Bilty {deleteTarget?.lr_number}
                        </DialogTitle>
                        <DialogDescription>
                            Provide a deletion reason (at least 3 characters).
                        </DialogDescription>
                    </DialogHeader>
                    <Input
                        value={deleteRemark}
                        onChange={(e) => setDeleteRemark(e.target.value)}
                        placeholder="Deletion reason"
                    />
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setDeleteTarget(null)}
                        >
                            Close
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={submitDelete}
                            disabled={deleteRemark.trim().length < 3}
                        >
                            Delete Bilty
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
