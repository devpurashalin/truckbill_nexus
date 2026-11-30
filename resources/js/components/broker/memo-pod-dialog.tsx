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
import { formatAmount } from '@/lib/display-format';
import { formatInr } from '@/lib/money';

type MemoContext = {
    customer_name: string | null;
    today: string;
    receipts: Array<{
        id: string;
        lr_number: string;
        lr_date: string | null;
        vehicle_registration: string | null;
        freight_total: string | null;
    }>;
};

type MemoForm = {
    lorry_receipt_ids: string[];
    memo_number: string;
    memo_date: string;
    pod_document: File | null;
};

export type MemoPodUrls = { memo_context: string; memo_store: string };

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    lorryReceiptIds: string[];
    urls: MemoPodUrls;
    onAssigned?: (lorryReceiptIds: string[]) => void;
};

/** Legacy "Memo / POD": one memo reference for Bilties of one customer; assigning it marks them Delivered. */
export function MemoPodDialog({
    open,
    onOpenChange,
    lorryReceiptIds,
    urls,
    onAssigned,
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
    const podDocumentError = (form.errors as Record<string, string | undefined>)
        .pod_document;
    const totalFreight = receipts.reduce(
        (sum, row) => sum + Number(row.freight_total ?? 0),
        0,
    );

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
                    className="fb-pay-dialog gap-0 overflow-hidden border border-slate-200 p-0 sm:max-w-4xl"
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
                            className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                        >
                            {loadError}
                        </p>
                    ) : null}

                    {!context && !loadError ? (
                        <p className="py-6 text-center text-sm text-slate-500">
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
                            <p className="text-sm">
                                <span className="text-slate-500">
                                    Customer:
                                </span>{' '}
                                <strong>{context.customer_name ?? '—'}</strong>
                            </p>

                            <div
                                className="grid gap-4 sm:grid-cols-2"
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
                            </div>

                            <div className="fb-pay-panel fb-pay-panel--alloc overflow-hidden">
                                <div className="fb-pay-panel__head">
                                    Selected Bilties
                                </div>
                                <div className="fb-pay-panel__body--flush overflow-x-auto">
                                    <table className="fb-pay-table mb-0 w-full">
                                        <thead>
                                            <tr>
                                                <th
                                                    scope="col"
                                                    className="px-3 py-2 text-start"
                                                >
                                                    LR No
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="px-3 py-2 text-start"
                                                >
                                                    Date
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="px-3 py-2 text-start"
                                                >
                                                    Truck
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="px-3 py-2 text-end"
                                                >
                                                    Freight
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {receipts.map((row) => (
                                                <tr
                                                    key={row.id}
                                                    className="border-t border-slate-100 align-top"
                                                >
                                                    <td className="px-3 py-2 font-medium">
                                                        {row.lr_number}
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        {row.lr_date ?? '—'}
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        {row.vehicle_registration ??
                                                            '—'}
                                                    </td>
                                                    <td className="px-3 py-2 text-end tabular-nums">
                                                        {formatAmount(
                                                            row.freight_total,
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                        <tfoot>
                                            <tr className="border-t border-slate-200 bg-slate-50 font-semibold">
                                                <td
                                                    className="px-3 py-2 text-end"
                                                    colSpan={3}
                                                >
                                                    Total Freight
                                                </td>
                                                <td className="px-3 py-2 text-end tabular-nums">
                                                    {formatInr(totalFreight)}
                                                </td>
                                            </tr>
                                        </tfoot>
                                    </table>
                                </div>
                            </div>

                            <PodDocumentField
                                file={form.data.pod_document}
                                error={podDocumentError}
                                onChange={(file) => {
                                    form.setData('pod_document', file);
                                    form.clearErrors('pod_document');
                                }}
                            />
                            <FieldError
                                message={
                                    (
                                        form.errors as Record<
                                            string,
                                            string | undefined
                                        >
                                    ).lorry_receipt_ids
                                }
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
                        isBulk
                            ? `Assign this Memo / POD to ${receipts.length} Bilties?`
                            : 'Assign this Memo / POD?'
                    }
                    description="The selected Bilties will be marked Delivered and grouped under this memo for invoicing."
                    processing={form.processing}
                    confirmLabel="Assign Memo / POD"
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
                            table: {
                                headers: ['LR No', 'Date', 'Truck', 'Freight'],
                                rows: receipts.map((row) => [
                                    row.lr_number,
                                    row.lr_date ?? '—',
                                    row.vehicle_registration ?? '—',
                                    formatAmount(row.freight_total),
                                ]),
                            },
                            fields: [
                                {
                                    label: 'Total Freight',
                                    value: formatInr(totalFreight),
                                    emphasis: 'total',
                                },
                            ],
                        },
                    ]}
                />
            ) : null}
        </>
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
    onChange,
}: {
    file: File | null;
    error?: string;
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
        <div className="space-y-1.5" data-testid="memo-common-pod-upload">
            <Label htmlFor="memo_pod_document" className="block">
                POD Document{' '}
                <span className="font-normal text-slate-500">
                    (optional, shared by all selected Bilties)
                </span>
            </Label>
            <Input
                ref={inputRef}
                id="memo_pod_document"
                type="file"
                accept={POD_ACCEPT}
                className={file ? 'sr-only' : 'max-w-md cursor-pointer'}
                aria-invalid={error ? true : undefined}
                onChange={(event) => onChange(event.target.files?.[0] ?? null)}
            />
            {file ? (
                <div
                    className="flex max-w-md items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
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
            <p className="text-xs text-slate-500">
                PDF or image, up to 2 MB. One upload applies to every selected
                Bilty and does not change delivery status.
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
