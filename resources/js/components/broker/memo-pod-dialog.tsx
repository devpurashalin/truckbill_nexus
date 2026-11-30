import { useForm, useHttp } from '@inertiajs/react';
import { FileText, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FormConfirmationDialog } from '@/components/form-confirmation/form-confirmation-dialog';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDisplayDateSmart } from '@/lib/dates';
import { formatAmount, formatRate } from '@/lib/display-format';

type MemoReceipt = {
    id: string;
    lr_number: string;
    vehicle_registration: string | null;
    freight_rate: string | null;
    bilty_amount: string | null;
    shortage: string | null;
    damage: string | null;
};

type MemoContext = {
    customer_name: string | null;
    today: string;
    can_view_freight: boolean;
    receipts: MemoReceipt[];
    totals: {
        bilty_amount: string | null;
        shortage: string | null;
        damage: string | null;
    };
};

type MemoForm = {
    lorry_receipt_ids: string[];
    memo_number: string;
    memo_date: string;
    pod_document: File | null;
    mark_delivered: boolean;
};

export type MemoPodUrls = { memo_context: string; memo_store: string };

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    lorryReceiptIds: string[];
    urls: MemoPodUrls;
    onAssigned?: (lorryReceiptIds: string[]) => void;
    /** Mark as Delivered → Yes: deliver and assign in one server transaction. */
    markDelivered?: boolean;
};

/**
 * Memo / POD ID Assignment: one memo reference for Bilties of one customer.
 * Assignment alone never changes delivery status; with `markDelivered` the Bilty is delivered on the memo date.
 */
export function MemoPodDialog({
    open,
    onOpenChange,
    lorryReceiptIds,
    urls,
    onAssigned,
    markDelivered = false,
}: Props) {
    const [context, setContext] = useState<MemoContext | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [attempted, setAttempted] = useState(false);
    const contextRequest = useHttp<Record<string, never>, MemoContext>({});
    const form = useForm<MemoForm>({
        lorry_receipt_ids: [],
        memo_number: '',
        memo_date: '',
        pod_document: null,
        mark_delivered: markDelivered,
    });

    const idsKey = lorryReceiptIds.join(',');
    const memoNumberRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (!open || idsKey === '') {
            return;
        }
        setContext(null);
        setLoadError(null);
        setAttempted(false);
        form.clearErrors();
        let active = true;
        const query = new URLSearchParams();
        for (const id of idsKey.split(',')) {
            query.append('lorry_receipt_ids[]', id);
        }
        void contextRequest.get(`${urls.memo_context}?${query}`, {
            onSuccess: (payload) => {
                if (!active) {
                    return;
                }
                setContext(payload);
                form.setData({
                    lorry_receipt_ids: payload.receipts.map((row) => row.id),
                    memo_number: '',
                    memo_date: payload.today,
                    pod_document: null,
                    mark_delivered: markDelivered,
                });
            },
            onError: (errors) => {
                if (!active) {
                    return;
                }
                setLoadError(
                    Object.values(errors)[0] ??
                        'These Bilties cannot share a Memo / POD.',
                );
            },
            onHttpException: () => {
                if (!active) {
                    return false;
                }
                setLoadError('Unable to load the selected Bilties. Try again.');

                return false;
            },
            onNetworkError: () => {
                if (!active) {
                    return false;
                }
                setLoadError('Network error while loading Bilties. Try again.');

                return false;
            },
        });
        return () => {
            active = false;
        };
        // Reload only when the dialog opens for a different selection.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, idsKey]);

    useEffect(() => {
        if (open && context !== null) {
            memoNumberRef.current?.focus();
        }
    }, [open, context]);

    const receipts = context?.receipts ?? [];
    const showFreight = context?.can_view_freight ?? false;
    const isBulk = receipts.length > 1;
    const dialogTitle = isBulk
        ? `Bulk Memo / POD ID Assignment — ${receipts.length} Bilties`
        : 'Memo / POD ID Assignment';
    const memoMissing = form.data.memo_number.trim() === '';
    const futureDate = context !== null && form.data.memo_date > context.today;
    const clientErrors: Partial<Record<keyof MemoForm, string>> = {
        ...(memoMissing ? { memo_number: 'Enter the Memo / POD number.' } : {}),
        ...(futureDate
            ? { memo_date: 'The memo date cannot be in the future.' }
            : {}),
    };
    const errorFor = (key: keyof MemoForm): string | undefined =>
        form.errors[key] ??
        (attempted || (key === 'memo_date' && futureDate)
            ? clientErrors[key]
            : undefined);
    const serverErrors = form.errors as Record<string, string | undefined>;

    const submit = () => {
        form.post(urls.memo_store, {
            forceFormData: true,
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => {
                setConfirmOpen(false);
                onOpenChange(false);
                onAssigned?.(receipts.map((row) => row.id));
            },
            onError: () => setConfirmOpen(false),
        });
    };

    const tableHeaders = showFreight
        ? [
              'Bilty Number',
              'Truck Number',
              'Freight Rate',
              'Bilty Amount',
              'Shortage',
              'Damage',
          ]
        : ['Bilty Number', 'Truck Number'];
    const tableRows = receipts.map((row) => [
        row.lr_number,
        row.vehicle_registration ?? '—',
        ...(showFreight
            ? [
                  formatRate(row.freight_rate),
                  formatAmount(row.bilty_amount),
                  formatAmount(row.shortage),
                  formatAmount(row.damage),
              ]
            : []),
    ]);

    return (
        <>
            <Dialog
                open={open}
                onOpenChange={(next) => {
                    if (!form.processing) {
                        onOpenChange(next);
                    }
                }}
            >
                <DialogContent
                    className="fb-pay-dialog gap-0 overflow-hidden border border-slate-200 p-0 sm:max-w-5xl"
                    data-testid="memo-pod-modal"
                    onOpenAutoFocus={(event) => {
                        if (context !== null) {
                            event.preventDefault();
                            memoNumberRef.current?.focus();
                        }
                    }}
                >
                    <DialogHeader className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-left">
                        <DialogTitle className="text-base font-extrabold text-slate-900">
                            {context ? dialogTitle : 'Memo / POD'}
                        </DialogTitle>
                    </DialogHeader>

                    {loadError ? (
                        <p
                            role="alert"
                            className="m-4 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                        >
                            {loadError}
                        </p>
                    ) : null}

                    {!context && !loadError ? (
                        <p
                            className="py-6 text-center text-sm text-slate-500"
                            role="status"
                        >
                            Loading Bilties…
                        </p>
                    ) : null}

                    {context ? (
                        <form
                            id="memo-pod-form"
                            className="fb-pay-dialog__body space-y-3"
                            onSubmit={(event) => {
                                event.preventDefault();
                                setAttempted(true);
                                if (Object.keys(clientErrors).length === 0) {
                                    setConfirmOpen(true);
                                }
                            }}
                        >
                            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
                                <p>
                                    <span className="text-slate-500">
                                        Customer:
                                    </span>{' '}
                                    <strong>
                                        {context.customer_name ?? '—'}
                                    </strong>
                                </p>
                                {markDelivered ? (
                                    <p
                                        className="text-xs font-medium text-emerald-700"
                                        data-testid="memo-pod-mark-delivered-note"
                                    >
                                        The Bilty is marked Delivered on the
                                        Memo Date when you confirm.
                                    </p>
                                ) : null}
                            </div>

                            <div
                                className="grid items-start gap-3 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,0.8fr)_minmax(0,1.6fr)]"
                                data-testid="memo-panel-header-fields"
                            >
                                <div className="space-y-1">
                                    <Label htmlFor="memo_number" required>
                                        Memo / POD No.
                                    </Label>
                                    <Input
                                        ref={memoNumberRef}
                                        id="memo_number"
                                        maxLength={64}
                                        autoComplete="off"
                                        value={form.data.memo_number}
                                        aria-invalid={
                                            errorFor('memo_number')
                                                ? true
                                                : undefined
                                        }
                                        onChange={(event) => {
                                            form.setData(
                                                'memo_number',
                                                event.target.value,
                                            );
                                            form.clearErrors('memo_number');
                                        }}
                                    />
                                    <FieldError
                                        message={errorFor('memo_number')}
                                    />
                                </div>
                                <div className="space-y-1">
                                    <Label htmlFor="memo_date">Memo Date</Label>
                                    <Input
                                        id="memo_date"
                                        type="date"
                                        max={context.today}
                                        value={form.data.memo_date}
                                        aria-invalid={
                                            errorFor('memo_date')
                                                ? true
                                                : undefined
                                        }
                                        onChange={(event) => {
                                            form.setData(
                                                'memo_date',
                                                event.target.value,
                                            );
                                            form.clearErrors('memo_date');
                                        }}
                                    />
                                    <FieldError
                                        message={errorFor('memo_date')}
                                    />
                                </div>
                                <PodDocumentField
                                    file={form.data.pod_document}
                                    error={serverErrors.pod_document}
                                    shared={isBulk}
                                    onChange={(file) => {
                                        form.setData('pod_document', file);
                                        form.clearErrors('pod_document');
                                    }}
                                />
                            </div>

                            <SelectedBiltiesTable
                                receipts={receipts}
                                totals={context.totals}
                                showFreight={showFreight}
                            />

                            <FieldError
                                message={serverErrors.lorry_receipt_ids}
                            />
                        </form>
                    ) : null}

                    <DialogFooter className="fb-pay-dialog__footer">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={form.processing}
                            onClick={() => onOpenChange(false)}
                        >
                            Close
                        </Button>
                        {context ? (
                            <Button
                                type="submit"
                                form="memo-pod-form"
                                disabled={
                                    form.processing ||
                                    (attempted &&
                                        Object.keys(clientErrors).length > 0)
                                }
                                className="bg-[#2FB36F] text-white hover:bg-[#279960]"
                            >
                                Review Memo / POD
                            </Button>
                        ) : null}
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {context ? (
                <FormConfirmationDialog
                    open={confirmOpen}
                    onOpenChange={setConfirmOpen}
                    size="extraWide"
                    mode="create"
                    title={
                        markDelivered
                            ? 'Mark as Delivered and assign this Memo / POD?'
                            : isBulk
                              ? `Assign this Memo / POD to ${receipts.length} Bilties?`
                              : 'Assign this Memo / POD?'
                    }
                    description={
                        markDelivered
                            ? 'The Bilty is marked Delivered on the Memo Date and the Memo / POD is assigned in one step.'
                            : 'Delivery status does not change. The Memo / POD groups these Bilties for invoicing.'
                    }
                    processing={form.processing}
                    confirmLabel={
                        markDelivered
                            ? 'Mark Delivered & Assign'
                            : 'Assign Memo / POD'
                    }
                    onConfirm={submit}
                    sections={[
                        {
                            title: 'Memo / POD',
                            fields: [
                                {
                                    label: 'Customer',
                                    value: context.customer_name ?? '—',
                                },
                                {
                                    label: 'Memo / POD No.',
                                    value: form.data.memo_number.trim(),
                                },
                                {
                                    label: 'Memo Date',
                                    value: formatDisplayDateSmart(
                                        form.data.memo_date,
                                    ),
                                },
                                {
                                    label: 'POD document',
                                    value: form.data.pod_document
                                        ? form.data.pod_document.name
                                        : '—',
                                },
                            ],
                        },
                        {
                            title: 'Bilties',
                            layout: 'full',
                            table: { headers: tableHeaders, rows: tableRows },
                            fields: showFreight
                                ? [
                                      {
                                          label: 'Total Bilty Amount',
                                          value: formatAmount(
                                              context.totals.bilty_amount,
                                          ),
                                          emphasis: 'total',
                                      },
                                  ]
                                : [],
                        },
                    ]}
                />
            ) : null}
        </>
    );
}

/** Read-only Bilty facts; Shortage and Damage are edited only on Lorry Hire Edit. */
function SelectedBiltiesTable({
    receipts,
    totals,
    showFreight,
}: {
    receipts: MemoReceipt[];
    totals: MemoContext['totals'];
    showFreight: boolean;
}) {
    const amountCell = 'px-3 py-1.5 text-end tabular-nums whitespace-nowrap';

    return (
        <div className="fb-pay-panel fb-pay-panel--alloc overflow-hidden">
            <div className="fb-pay-panel__head">Selected Bilties</div>
            <div
                className="fb-pay-panel__body--flush max-h-[min(36vh,18rem)] overflow-auto"
                data-testid="memo-pod-selected-bilties"
            >
                <table className="fb-pay-table mb-0 w-full">
                    <thead className="sticky top-0 z-10 bg-white">
                        <tr>
                            <th scope="col" className="px-3 py-2 text-start">
                                Bilty Number
                            </th>
                            <th scope="col" className="px-3 py-2 text-start">
                                Truck Number
                            </th>
                            {showFreight ? (
                                <>
                                    <th
                                        scope="col"
                                        className="px-3 py-2 text-end"
                                    >
                                        Freight Rate
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-3 py-2 text-end"
                                    >
                                        Bilty Amount
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-3 py-2 text-end"
                                    >
                                        Shortage
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-3 py-2 text-end"
                                    >
                                        Damage
                                    </th>
                                </>
                            ) : null}
                        </tr>
                    </thead>
                    <tbody>
                        {receipts.map((row) => (
                            <tr
                                key={row.id}
                                className="border-t border-slate-100"
                            >
                                <td className="px-3 py-1.5 font-medium">
                                    {row.lr_number}
                                </td>
                                <td className="px-3 py-1.5">
                                    {row.vehicle_registration ?? '—'}
                                </td>
                                {showFreight ? (
                                    <>
                                        <td className={amountCell}>
                                            {formatRate(row.freight_rate)}
                                        </td>
                                        <td className={amountCell}>
                                            {formatAmount(row.bilty_amount)}
                                        </td>
                                        <td className={amountCell}>
                                            {formatAmount(row.shortage)}
                                        </td>
                                        <td className={amountCell}>
                                            {formatAmount(row.damage)}
                                        </td>
                                    </>
                                ) : null}
                            </tr>
                        ))}
                    </tbody>
                    {showFreight ? (
                        <tfoot className="sticky bottom-0 bg-slate-50">
                            <tr
                                className="border-t border-slate-200 font-semibold"
                                data-testid="memo-pod-totals"
                            >
                                <th
                                    scope="row"
                                    colSpan={3}
                                    className="px-3 py-1.5 text-end"
                                >
                                    Total
                                </th>
                                <td className={amountCell}>
                                    {formatAmount(totals.bilty_amount)}
                                </td>
                                <td className={amountCell}>
                                    {formatAmount(totals.shortage)}
                                </td>
                                <td className={amountCell}>
                                    {formatAmount(totals.damage)}
                                </td>
                            </tr>
                        </tfoot>
                    ) : null}
                </table>
            </div>
        </div>
    );
}

const POD_ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp';

function fileSizeLabel(bytes: number): string {
    return bytes >= 1024 * 1024
        ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Shared POD upload: styled file input, then the chosen file with Replace / Remove. */
function PodDocumentField({
    file,
    error,
    shared,
    onChange,
}: {
    file: File | null;
    error?: string;
    shared: boolean;
    onChange: (file: File | null) => void;
}) {
    const inputRef = useRef<HTMLInputElement>(null);

    const clear = () => {
        if (inputRef.current) {
            inputRef.current.value = '';
        }
        onChange(null);
    };

    return (
        <div className="min-w-0 space-y-1" data-testid="memo-common-pod-upload">
            <Label htmlFor="memo_pod_document" className="block">
                POD Document{' '}
                <span className="font-normal text-slate-500">
                    {shared ? '(optional, shared by all)' : '(optional)'}
                </span>
            </Label>
            <Input
                ref={inputRef}
                id="memo_pod_document"
                type="file"
                accept={POD_ACCEPT}
                className={file ? 'sr-only' : 'cursor-pointer'}
                aria-invalid={error ? true : undefined}
                aria-describedby="memo_pod_document_hint"
                onChange={(event) => onChange(event.target.files?.[0] ?? null)}
            />
            {file ? (
                <div
                    className="flex h-9 min-w-0 items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2 text-sm"
                    data-testid="memo-pod-selected-file"
                >
                    <FileText
                        className="size-4 shrink-0 text-slate-500"
                        aria-hidden
                    />
                    <span className="min-w-0 flex-1 truncate font-medium text-slate-800">
                        {file.name}
                    </span>
                    <span className="shrink-0 text-xs text-slate-500">
                        {fileSizeLabel(file.size)}
                    </span>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => inputRef.current?.click()}
                    >
                        Replace
                    </Button>
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-destructive"
                        aria-label={`Remove ${file.name}`}
                        onClick={clear}
                    >
                        <X className="size-3.5" aria-hidden />
                        Remove
                    </Button>
                </div>
            ) : null}
            <FieldError message={error} />
            <p id="memo_pod_document_hint" className="text-xs text-slate-500">
                PDF or image, up to 2 MB.
            </p>
        </div>
    );
}

function FieldError({ message }: { message?: string }) {
    return message ? (
        <p role="alert" className="text-xs text-destructive">
            {message}
        </p>
    ) : null;
}
