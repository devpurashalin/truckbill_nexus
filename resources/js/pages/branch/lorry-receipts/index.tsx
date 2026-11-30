import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    ArrowRightLeft,
    Ban,
    Eye,
    Link2,
    Pencil,
    Plus,
    Printer,
    Receipt,
    RotateCcw,
    Trash2,
    Truck,
    Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { AppIconAction } from '@/components/app-icon-action';
import {
    AppIndexFilters,
    AppIndexListCard,
    AppIndexPage,
} from '@/components/app-index-page';
import { formatAmount, formatKgAsMt } from '@/lib/display-format';
import { formatDisplayDate } from '@/lib/dates';
import { TablePagination } from '@/components/table-pagination';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';

type PrimaryOperation = {
    label: string;
    url: string;
    kind: string;
    expenses_url?: string;
    change_status_url?: string;
    next_status?: string | null;
    default_starting_odometer?: string | null;
    invoice_create_url?: string | null;
    invoice_show_url?: string | null;
    invoice_number?: string | null;
};

type LrRow = {
    id: string;
    lr_number: string;
    lr_date: string | null;
    workflow_context: string;
    status: string;
    status_label?: string;
    from_text: string | null;
    to_text: string | null;
    loading_station: string | null;
    unloading_station: string | null;
    vehicle_registration: string | null;
    vehicle_ownership_label: string | null;
    trip_id?: string | null;
    trip_type?: string | null;
    trip_type_label?: string | null;
    trip_sequence_no?: number | null;
    trip_pickup_code?: string | null;
    trip_drop_code?: string | null;
    billing_customer_name: string | null;
    charged_weight_total: string;
    freight_total: string;
    primary_operation?: PrimaryOperation | null;
    show_url: string;
    edit_url?: string | null;
    cancel_url?: string | null;
    print_url?: string;
    destroy_url?: string | null;
    consignor_name: string | null;
    consignee_name: string | null;
    linked_group?: {
        id: string;
        group_number: string;
        show_url: string;
    } | null;
};

type Option = { value: string; label: string };

type CreateAction =
    | {
          mode: 'direct';
          label: string;
          url: string;
      }
    | {
          mode: 'blocked';
          label: string;
          reason: string;
      };

type Props = {
    filters: {
        q: string;
        status: string;
        workflow_context: string;
        ownership?: string;
        from_date?: string;
        to_date?: string;
        consignor_party_id?: string;
        consignee_party_id?: string;
    };
    filterOptions?: {
        consignors: Array<{ id: string; name: string }>;
        consignees: Array<{ id: string; name: string }>;
    };
    permissions: {
        can_create: boolean;
        can_edit?: boolean;
        can_view_freight?: boolean;
        can_delete?: boolean;
    };
    statusOptions: Option[];
    contextOptions: Option[];
    createAction: CreateAction | null;
    linkedCreateUrl?: string | null;
    lorryReceipts: {
        data: LrRow[];
        meta: {
            current_page: number;
            last_page: number;
            total: number;
            per_page?: number;
        };
    };
    urls: { index: string; create: string };
};

const selectClass =
    'block h-9 w-full min-w-[8.5rem] rounded-md border border-input bg-background px-2.5 text-sm';

function routeLabel(row: LrRow): string {
    const from = row.loading_station ?? row.from_text ?? '—';
    const to = row.unloading_station ?? row.to_text ?? '—';

    return `${from} → ${to}`;
}

function CreateBiltyAction({ action }: { action: CreateAction }) {
    if (action.mode === 'blocked') {
        return (
            <p className="max-w-xs text-right text-xs text-white/90">
                {action.reason}
            </p>
        );
    }

    return (
        <Link
            href={action.url}
            data-testid="create-lr-direct"
            className="app-index-header-btn gap-1.5"
        >
            <Plus className="size-3.5" aria-hidden />
            Add New Good Receipt (Bilty)
        </Link>
    );
}

function nextStatusLabel(status: string | null | undefined): string {
    if (status === 'in_progress') {
        return 'In Progress';
    }
    if (status === 'delivered') {
        return 'Delivered';
    }

    return status ?? '';
}

export default function LorryReceiptsIndex({
    filters,
    filterOptions,
    permissions,
    statusOptions,
    createAction,
    linkedCreateUrl,
    lorryReceipts,
    urls,
}: Props) {
    const { flash } = usePage().props as {
        flash?: { success?: string; info?: string };
    };
    const [q, setQ] = useState(filters.q);
    const [status, setStatus] = useState(filters.status);
    const [ownership, setOwnership] = useState(filters.ownership ?? '');
    const [fromDate, setFromDate] = useState(filters.from_date ?? '');
    const [toDate, setToDate] = useState(filters.to_date ?? '');
    const [consignorPartyId, setConsignorPartyId] = useState(
        filters.consignor_party_id ?? '',
    );
    const [consigneePartyId, setConsigneePartyId] = useState(
        filters.consignee_party_id ?? '',
    );
    const [deleteTarget, setDeleteTarget] = useState<LrRow | null>(null);
    const [deleteRemark, setDeleteRemark] = useState('');
    const [cancelTarget, setCancelTarget] = useState<LrRow | null>(null);
    const [cancelRemark, setCancelRemark] = useState('');
    const [statusTarget, setStatusTarget] = useState<LrRow | null>(null);
    const [statusRemark, setStatusRemark] = useState('');
    const [startingOdometer, setStartingOdometer] = useState('');
    const [endingOdometer, setEndingOdometer] = useState('');
    const mayViewFreight = permissions.can_view_freight !== false;
    const mayEdit = permissions.can_edit !== false;
    const columnCount = mayViewFreight ? 11 : 10;

    const applyFilters = (event: React.FormEvent) => {
        event.preventDefault();
        router.get(
            urls.index,
            {
                q: q || undefined,
                status: status || undefined,
                ownership: ownership || undefined,
                from_date: fromDate || undefined,
                to_date: toDate || undefined,
                consignor_party_id: consignorPartyId || undefined,
                consignee_party_id: consigneePartyId || undefined,
            },
            { preserveState: true },
        );
    };

    const resetFilters = () => {
        setQ('');
        setStatus('');
        setOwnership('');
        setFromDate('');
        setToDate('');
        setConsignorPartyId('');
        setConsigneePartyId('');
        router.get(urls.index, {}, { preserveState: true });
    };

    const submitDelete = () => {
        if (!deleteTarget?.destroy_url || deleteRemark.trim() === '') {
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

    const submitStatusChange = () => {
        const op = statusTarget?.primary_operation;
        if (!op?.change_status_url || !op.next_status) {
            return;
        }

        const payload: Record<string, string> = {
            status: op.next_status,
            remark: statusRemark.trim(),
        };

        if (
            op.next_status === 'in_progress' &&
            startingOdometer.trim() !== ''
        ) {
            payload.starting_odometer = startingOdometer.trim();
        }

        if (op.next_status === 'delivered' && endingOdometer.trim() !== '') {
            payload.ending_odometer = endingOdometer.trim();
        }

        router.post(op.change_status_url, payload, {
            preserveScroll: true,
            onSuccess: () => {
                setStatusTarget(null);
                setStatusRemark('');
                setStartingOdometer('');
                setEndingOdometer('');
            },
        });
    };

    const toolbar = (
        <div className="flex flex-wrap items-center gap-2">
            {permissions.can_create && createAction ? (
                <CreateBiltyAction action={createAction} />
            ) : null}
            {permissions.can_create && linkedCreateUrl ? (
                <Link
                    href={linkedCreateUrl}
                    data-testid="create-linked-bilty"
                    className="app-index-header-btn gap-1.5"
                >
                    <Link2 className="size-3.5" aria-hidden />
                    Add Linked Bilty
                </Link>
            ) : null}
        </div>
    );

    const statusDialogTitle = useMemo(() => {
        if (!statusTarget?.primary_operation?.next_status) {
            return 'Change Status';
        }

        return `Change Status → ${nextStatusLabel(statusTarget.primary_operation.next_status)}`;
    }, [statusTarget]);

    return (
        <>
            <Head title="Bilty Register" />
            <AppIndexPage>
                <AppIndexListCard title="Bilty Register" toolbar={toolbar}>
                    {flash?.success ? (
                        <p className="border-b border-[#e5e7eb] bg-emerald-50 px-4 py-2 text-sm text-emerald-800">
                            {flash.success}
                        </p>
                    ) : null}
                    {flash?.info ? (
                        <p className="border-b border-[#e5e7eb] bg-slate-50 px-4 py-2 text-sm text-slate-600">
                            {flash.info}
                        </p>
                    ) : null}

                    <AppIndexFilters onSubmit={applyFilters}>
                        <div className="flex min-w-[11rem] flex-1 flex-col gap-1">
                            <Label htmlFor="lr-q">Search</Label>
                            <Input
                                id="lr-q"
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                placeholder="Bilty No, route, customer…"
                                className="h-9"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <Label htmlFor="lr-status">Status</Label>
                            <select
                                id="lr-status"
                                className={selectClass}
                                value={status}
                                onChange={(e) => setStatus(e.target.value)}
                            >
                                <option value="">All</option>
                                {statusOptions.map((option) => (
                                    <option
                                        key={option.value}
                                        value={option.value}
                                    >
                                        {option.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="flex flex-col gap-1">
                            <Label htmlFor="lr-ownership">Ownership</Label>
                            <select
                                id="lr-ownership"
                                className={selectClass}
                                value={ownership}
                                onChange={(e) => setOwnership(e.target.value)}
                            >
                                <option value="">All</option>
                                <option value="own">Own Vehicle</option>
                                <option value="market">Market Vehicle</option>
                            </select>
                        </div>
                        <div className="flex flex-col gap-1">
                            <Label htmlFor="lr-from-date">From Date</Label>
                            <Input
                                id="lr-from-date"
                                type="date"
                                value={fromDate}
                                onChange={(e) => setFromDate(e.target.value)}
                                className="h-9"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <Label htmlFor="lr-to-date">To Date</Label>
                            <Input
                                id="lr-to-date"
                                type="date"
                                value={toDate}
                                onChange={(e) => setToDate(e.target.value)}
                                className="h-9"
                            />
                        </div>
                        {filterOptions?.consignors ? (
                            <div className="flex flex-col gap-1">
                                <Label htmlFor="lr-consignor">Consignor</Label>
                                <select
                                    id="lr-consignor"
                                    className={selectClass}
                                    value={consignorPartyId}
                                    onChange={(e) =>
                                        setConsignorPartyId(e.target.value)
                                    }
                                >
                                    <option value="">All</option>
                                    {filterOptions.consignors.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        ) : null}
                        {filterOptions?.consignees ? (
                            <div className="flex flex-col gap-1">
                                <Label htmlFor="lr-consignee">Consignee</Label>
                                <select
                                    id="lr-consignee"
                                    className={selectClass}
                                    value={consigneePartyId}
                                    onChange={(e) =>
                                        setConsigneePartyId(e.target.value)
                                    }
                                >
                                    <option value="">All</option>
                                    {filterOptions.consignees.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        ) : null}
                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                type="submit"
                                className="bg-[#2FB36F] text-white hover:bg-[#279960]"
                            >
                                Apply
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="gap-1.5"
                                onClick={resetFilters}
                            >
                                <RotateCcw className="size-3.5" aria-hidden />
                                Reset
                            </Button>
                        </div>
                    </AppIndexFilters>

                    <div className="overflow-x-auto">
                        <table className="app-index-table w-full text-[12px] [&_td]:px-1.5! [&_th]:px-1.5!">
                            <thead>
                                <tr>
                                    <th>GR Date</th>
                                    <th>Bilty No</th>
                                    <th>Customer</th>
                                    <th>Consignor</th>
                                    <th>Consignee</th>
                                    <th>Truck No</th>
                                    <th>Route</th>
                                    <th>Weight</th>
                                    {mayViewFreight ? <th>Freight</th> : null}
                                    <th>Status</th>
                                    <th className="text-center">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {lorryReceipts.data.length === 0 ? (
                                    <tr>
                                        <td colSpan={columnCount}>
                                            <p className="app-index-empty">
                                                No bilties found. Create a bilty
                                                or adjust filters.
                                            </p>
                                        </td>
                                    </tr>
                                ) : (
                                    lorryReceipts.data.map((row) => {
                                        const printUrl =
                                            row.print_url ??
                                            `${row.show_url}/print`;
                                        const op = row.primary_operation;
                                        const showEdit =
                                            mayEdit &&
                                            row.status === 'pending' &&
                                            Boolean(row.edit_url);
                                        const statusText =
                                            row.status_label ??
                                            row.status
                                                .replaceAll('_', ' ')
                                                .replace(/\b\w/g, (c) =>
                                                    c.toUpperCase(),
                                                );

                                        return (
                                            <tr key={row.id}>
                                                <td className="whitespace-nowrap">
                                                    {formatDisplayDate(
                                                        row.lr_date,
                                                    )}
                                                </td>
                                                <td className="whitespace-nowrap">
                                                    <div className="flex max-w-[5.25rem] flex-col items-start gap-0.5">
                                                        <div className="font-medium">
                                                            {row.lr_number}
                                                        </div>
                                                        <div className="flex flex-wrap items-center gap-0.5">
                                                            {row.vehicle_ownership_label ? (
                                                                <span className="rounded border border-slate-200 bg-slate-50 px-1 py-0 text-[10px] font-medium text-slate-700">
                                                                    {
                                                                        row.vehicle_ownership_label
                                                                    }
                                                                </span>
                                                            ) : null}
                                                            {row.trip_type_label ? (
                                                                <span
                                                                    className="rounded border border-sky-200 bg-sky-50 px-1 py-0 text-[10px] font-medium text-sky-800"
                                                                    data-testid="lr-trip-type-badge"
                                                                >
                                                                    {
                                                                        row.trip_type_label
                                                                    }
                                                                </span>
                                                            ) : null}
                                                            {row.trip_pickup_code &&
                                                            row.trip_drop_code ? (
                                                                <span
                                                                    className="rounded border border-indigo-200 bg-indigo-50 px-1 py-0 text-[10px] font-medium text-indigo-800"
                                                                    title="Multi-Point Trip allocation"
                                                                >
                                                                    {
                                                                        row.trip_pickup_code
                                                                    }
                                                                    →
                                                                    {
                                                                        row.trip_drop_code
                                                                    }
                                                                </span>
                                                            ) : null}
                                                            {row.linked_group ? (
                                                                <Link
                                                                    href={
                                                                        row
                                                                            .linked_group
                                                                            .show_url
                                                                    }
                                                                    data-testid="lr-linked-badge"
                                                                    className="inline-flex items-center gap-0.5 rounded border border-[#bae6fd] bg-[#f0f9ff] px-1 py-0 text-[10px] font-semibold text-[#0369a1] hover:underline"
                                                                    title={`Linked Bilty ${row.linked_group.group_number}`}
                                                                >
                                                                    <Link2
                                                                        className="size-2.5"
                                                                        aria-hidden
                                                                    />
                                                                    Linked{' '}
                                                                    {
                                                                        row
                                                                            .linked_group
                                                                            .group_number
                                                                    }
                                                                </Link>
                                                            ) : null}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td
                                                    title={
                                                        row.billing_customer_name ??
                                                        undefined
                                                    }
                                                >
                                                    <div className="max-w-[4.75rem] truncate">
                                                        {row.billing_customer_name ??
                                                            '—'}
                                                    </div>
                                                </td>
                                                <td
                                                    title={
                                                        row.consignor_name ??
                                                        undefined
                                                    }
                                                >
                                                    <div className="max-w-[4.25rem] truncate">
                                                        {row.consignor_name ??
                                                            '—'}
                                                    </div>
                                                </td>
                                                <td
                                                    title={
                                                        row.consignee_name ??
                                                        undefined
                                                    }
                                                >
                                                    <div className="max-w-[4.25rem] truncate">
                                                        {row.consignee_name ??
                                                            '—'}
                                                    </div>
                                                </td>
                                                <td className="whitespace-nowrap">
                                                    <div className="max-w-[6.25rem] truncate">
                                                        {row.vehicle_registration ??
                                                            '—'}
                                                    </div>
                                                </td>
                                                <td
                                                    className="text-[12px] text-slate-600"
                                                    title={routeLabel(row)}
                                                >
                                                    <div className="max-w-[4.75rem] truncate">
                                                        {routeLabel(row)}
                                                    </div>
                                                </td>
                                                <td className="tabular-nums">
                                                    {formatKgAsMt(
                                                        row.charged_weight_total,
                                                    )}
                                                </td>
                                                {mayViewFreight ? (
                                                    <td className="tabular-nums">
                                                        {formatAmount(
                                                            row.freight_total,
                                                        )}
                                                    </td>
                                                ) : null}
                                                <td>
                                                    <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                                                        {statusText}
                                                    </span>
                                                </td>
                                                <td className="whitespace-nowrap">
                                                    <div className="flex flex-nowrap items-center justify-center gap-0.5 [&_a]:size-7 [&_button]:size-7">
                                                        <AppIconAction
                                                            icon={Eye}
                                                            label={`View Bilty ${row.lr_number}`}
                                                            href={row.show_url}
                                                            variant="info"
                                                            size="sm"
                                                        />
                                                        {showEdit &&
                                                        row.edit_url ? (
                                                            <AppIconAction
                                                                icon={Pencil}
                                                                label={`Edit Bilty ${row.lr_number}`}
                                                                href={
                                                                    row.edit_url
                                                                }
                                                                variant="outline"
                                                                size="sm"
                                                            />
                                                        ) : null}
                                                        {op?.kind ===
                                                            'manage_expenses' &&
                                                        op.change_status_url &&
                                                        op.next_status ? (
                                                            <AppIconAction
                                                                icon={
                                                                    ArrowRightLeft
                                                                }
                                                                label={`Change Status to ${nextStatusLabel(op.next_status)}`}
                                                                onClick={() => {
                                                                    setStatusTarget(
                                                                        row,
                                                                    );
                                                                    setStatusRemark(
                                                                        '',
                                                                    );
                                                                    setStartingOdometer(
                                                                        op.default_starting_odometer ??
                                                                            '',
                                                                    );
                                                                    setEndingOdometer(
                                                                        '',
                                                                    );
                                                                }}
                                                                variant="primary"
                                                                size="sm"
                                                            />
                                                        ) : null}
                                                        {op?.kind ===
                                                            'manage_expenses' &&
                                                        op.expenses_url ? (
                                                            <AppIconAction
                                                                icon={Wallet}
                                                                label="Manage Expenses"
                                                                href={
                                                                    op.expenses_url
                                                                }
                                                                variant="outline"
                                                                size="sm"
                                                            />
                                                        ) : null}
                                                        {op?.kind ===
                                                            'manage_expenses' &&
                                                        op.invoice_create_url ? (
                                                            <AppIconAction
                                                                icon={Receipt}
                                                                label="Create Invoice"
                                                                href={
                                                                    op.invoice_create_url
                                                                }
                                                                variant="primary"
                                                                size="sm"
                                                            />
                                                        ) : null}
                                                        {op?.kind ===
                                                            'manage_expenses' &&
                                                        op.invoice_show_url ? (
                                                            <AppIconAction
                                                                icon={Receipt}
                                                                label={
                                                                    op.invoice_number
                                                                        ? `View Invoice ${op.invoice_number}`
                                                                        : 'View Invoice'
                                                                }
                                                                href={
                                                                    op.invoice_show_url
                                                                }
                                                                variant="primary"
                                                                size="sm"
                                                            />
                                                        ) : null}
                                                        {op?.kind ===
                                                            'create_lorry_hire' ||
                                                        op?.kind ===
                                                            'view_lorry_hire' ? (
                                                            <AppIconAction
                                                                icon={Truck}
                                                                label={op.label}
                                                                href={op.url}
                                                                variant="primary"
                                                                size="sm"
                                                            />
                                                        ) : null}
                                                        {printUrl ? (
                                                            <AppIconAction
                                                                icon={Printer}
                                                                label={`Print Bilty ${row.lr_number}`}
                                                                href={printUrl}
                                                                variant="outline"
                                                                size="sm"
                                                            />
                                                        ) : null}
                                                        {row.cancel_url ? (
                                                            <AppIconAction
                                                                icon={Ban}
                                                                label={`Cancel Bilty ${row.lr_number}`}
                                                                onClick={() => {
                                                                    setCancelTarget(
                                                                        row,
                                                                    );
                                                                    setCancelRemark(
                                                                        '',
                                                                    );
                                                                }}
                                                                variant="warning"
                                                                size="sm"
                                                            />
                                                        ) : null}
                                                        {row.destroy_url ? (
                                                            <AppIconAction
                                                                icon={Trash2}
                                                                label={`Delete Bilty ${row.lr_number}`}
                                                                onClick={() => {
                                                                    setDeleteTarget(
                                                                        row,
                                                                    );
                                                                    setDeleteRemark(
                                                                        '',
                                                                    );
                                                                }}
                                                                variant="destructive"
                                                                size="sm"
                                                            />
                                                        ) : null}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div className="border-t border-[#e5e7eb] px-4 py-3">
                        <TablePagination
                            baseUrl={urls.index}
                            meta={lorryReceipts.meta}
                            query={{
                                q: filters.q || undefined,
                                status: filters.status || undefined,
                                ownership: filters.ownership || undefined,
                            }}
                        />
                    </div>
                </AppIndexListCard>
            </AppIndexPage>

            <Dialog
                open={cancelTarget !== null}
                onOpenChange={(open) => {
                    if (!open) {
                        setCancelTarget(null);
                        setCancelRemark('');
                    }
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Cancel Bilty</DialogTitle>
                        <DialogDescription>
                            Cancel Bilty {cancelTarget?.lr_number}. Enter a
                            mandatory remark for the cancellation audit log.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2">
                        <Label htmlFor="cancel-remark" required>
                            Cancellation remark
                        </Label>
                        <Input
                            id="cancel-remark"
                            required
                            value={cancelRemark}
                            onChange={(e) => setCancelRemark(e.target.value)}
                            placeholder="Reason for cancellation"
                        />
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                                setCancelTarget(null);
                                setCancelRemark('');
                            }}
                        >
                            Keep Bilty
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={cancelRemark.trim() === ''}
                            onClick={submitCancel}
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
                        setDeleteRemark('');
                    }
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete Pending Bilty</DialogTitle>
                        <DialogDescription>
                            Soft-delete Bilty {deleteTarget?.lr_number}. This
                            cannot be undone from the register. Enter a
                            mandatory remark.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2">
                        <Label htmlFor="delete-remark" required>
                            Deletion remark
                        </Label>
                        <Input
                            id="delete-remark"
                            required
                            value={deleteRemark}
                            onChange={(e) => setDeleteRemark(e.target.value)}
                            placeholder="Reason for deletion"
                        />
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                                setDeleteTarget(null);
                                setDeleteRemark('');
                            }}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={deleteRemark.trim() === ''}
                            onClick={submitDelete}
                        >
                            Delete Bilty
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={statusTarget !== null}
                onOpenChange={(open) => {
                    if (!open) {
                        setStatusTarget(null);
                        setStatusRemark('');
                        setStartingOdometer('');
                        setEndingOdometer('');
                    }
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{statusDialogTitle}</DialogTitle>
                        <DialogDescription>
                            Current status:{' '}
                            {statusTarget?.status_label ??
                                statusTarget?.status ??
                                '—'}
                            . Associated Trip state will update with this
                            change.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-3">
                        {statusTarget?.primary_operation?.next_status ===
                        'in_progress' ? (
                            <div className="space-y-1">
                                <Label htmlFor="starting-odo">
                                    Starting odometer
                                </Label>
                                <Input
                                    id="starting-odo"
                                    value={startingOdometer}
                                    onChange={(e) =>
                                        setStartingOdometer(e.target.value)
                                    }
                                    inputMode="decimal"
                                />
                            </div>
                        ) : null}
                        {statusTarget?.primary_operation?.next_status ===
                        'delivered' ? (
                            <div className="space-y-1">
                                <Label htmlFor="ending-odo">
                                    Ending odometer
                                </Label>
                                <Input
                                    id="ending-odo"
                                    value={endingOdometer}
                                    onChange={(e) =>
                                        setEndingOdometer(e.target.value)
                                    }
                                    inputMode="decimal"
                                />
                            </div>
                        ) : null}
                        <div className="space-y-1">
                            <Label htmlFor="status-remark">Remark</Label>
                            <Input
                                id="status-remark"
                                value={statusRemark}
                                onChange={(e) =>
                                    setStatusRemark(e.target.value)
                                }
                                placeholder="Optional remark"
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                                setStatusTarget(null);
                                setStatusRemark('');
                            }}
                        >
                            Cancel
                        </Button>
                        <Button type="button" onClick={submitStatusChange}>
                            Confirm Status Change
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
