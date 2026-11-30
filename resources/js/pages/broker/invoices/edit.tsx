import { Form, Head, Link } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import {
    InvoiceConfirmationDialog,
    type InvoiceConfirmationReview,
    type InvoicePartyReview,
    type InvoiceTotalsReview,
} from '@/components/broker/invoice-confirmation-dialog';
import { diffScalarFields } from '@/components/form-confirmation/diff';
import type { ChangeReview } from '@/components/form-confirmation/types';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    LrfPage,
    LrfSection,
} from '@/pages/branch/lorry-receipts/lr-form-sections';
import { formatDisplayDate } from '@/lib/dates';
import { formatAmount } from '@/lib/display-format';

type EligibleLr = {
    id: string;
    lr_number: string;
    lr_date: string | null;
    billing_customer_party_id: string | null;
    billing_customer_name: string | null;
    freight_total: string | null;
    memo_number: string | null;
    pod_number: string | null;
};

type Preview = InvoiceTotalsReview & {
    supplier_gstin?: string | null;
    supplier_state?: string | null;
    billing_customer?: InvoicePartyReview | null;
    lines?: Array<{
        lorry_receipt_id: string;
        lr_number: string;
        freight_amount: string | null;
        charges_amount: string | null;
        shortage_damage_amount: string | null;
        line_total: string | null;
    }>;
};

type Props = {
    invoice: {
        id: string;
        invoice_number: string;
        manual_invoice_number: string | null;
        invoice_date_iso: string | null;
        due_date_iso: string | null;
        billing_customer_name: string | null;
        custom_invoice_type: string | null;
        taxable_total: string | null;
        gst_amount: string | null;
        invoice_total: string | null;
    };
    selectedLorryReceiptIds: string[];
    eligibleWithMemo: EligibleLr[];
    eligibleWithoutMemo: EligibleLr[];
    permissions: { can_view_freight: boolean; can_edit: boolean };
    urls: {
        show: string;
        index: string;
        update: string;
        destroy: string;
        preview: string;
    };
};

function ReceiptChecklist({
    receipts,
    selected,
    onToggle,
}: {
    receipts: EligibleLr[];
    selected: string[];
    onToggle: (id: string) => void;
}) {
    if (receipts.length === 0) {
        return null;
    }

    return (
        <ul className="space-y-2">
            {receipts.map((lr) => (
                <li key={lr.id}>
                    <label className="flex cursor-pointer items-start gap-2 text-sm">
                        <input
                            type="checkbox"
                            className="mt-1"
                            checked={selected.includes(lr.id)}
                            onChange={() => onToggle(lr.id)}
                        />
                        <span>
                            <span className="font-medium">{lr.lr_number}</span>
                            {lr.lr_date ? ` · ${lr.lr_date}` : ''}
                            {lr.memo_number ? ` · Memo ${lr.memo_number}` : ''}
                            {lr.pod_number ? ` · POD ${lr.pod_number}` : ''}
                            {lr.freight_total
                                ? ` · ${formatAmount(lr.freight_total)}`
                                : ''}
                        </span>
                    </label>
                </li>
            ))}
        </ul>
    );
}

export default function BrokerInvoiceEdit({
    invoice,
    selectedLorryReceiptIds,
    eligibleWithMemo,
    eligibleWithoutMemo,
    urls,
}: Props) {
    const [selected, setSelected] = useState<string[]>(
        selectedLorryReceiptIds ?? [],
    );
    const [manualNumber, setManualNumber] = useState(
        invoice.manual_invoice_number ?? '',
    );
    const [invoiceDate, setInvoiceDate] = useState(
        invoice.invoice_date_iso ?? '',
    );
    const [dueDate, setDueDate] = useState(invoice.due_date_iso ?? '');
    const [remark, setRemark] = useState('');
    const [preview, setPreview] = useState<Preview | null>(null);
    const submitAllowed = useRef(false);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [confirmErrors, setConfirmErrors] = useState<string[]>([]);
    const [submitting, setSubmitting] = useState(false);

    const isCustom = Boolean(invoice.custom_invoice_type);

    const toggle = (id: string) => {
        setSelected((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
        );
    };

    useEffect(() => {
        if (isCustom || selected.length === 0) {
            setPreview(null);

            return;
        }

        const token = document
            .querySelector('meta[name="csrf-token"]')
            ?.getAttribute('content');

        fetch(urls.preview, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'X-XSRF-TOKEN': token ?? '',
            },
            body: JSON.stringify({ lorry_receipt_ids: selected }),
        })
            .then((res) => res.json())
            .then((data: Preview) => setPreview(data))
            .catch(() => setPreview(null));
    }, [isCustom, selected, urls.preview]);

    const receiptNumber = (id: string): string =>
        [...eligibleWithMemo, ...eligibleWithoutMemo].find((lr) => lr.id === id)
            ?.lr_number ?? '—';
    const biltyChanges = (): ChangeReview[] => {
        if (isCustom) {
            return [];
        }
        const original = selectedLorryReceiptIds ?? [];

        return [
            ...selected
                .filter((id) => !original.includes(id))
                .map((id): ChangeReview => ({
                    label: 'Bilty',
                    previous: '—',
                    next: receiptNumber(id),
                    changeType: 'added',
                })),
            ...original
                .filter((id) => !selected.includes(id))
                .map((id): ChangeReview => ({
                    label: 'Bilty',
                    previous: receiptNumber(id),
                    next: '—',
                    changeType: 'removed',
                })),
        ];
    };
    const totalChanges = (): ChangeReview[] =>
        preview
            ? diffScalarFields(
                  {
                      taxable_total: invoice.taxable_total,
                      gst_amount: invoice.gst_amount,
                      invoice_total: invoice.invoice_total,
                  },
                  {
                      taxable_total: preview.taxable_total,
                      gst_amount: preview.gst_amount,
                      invoice_total: preview.invoice_total,
                  },
                  [
                      {
                          key: 'taxable_total',
                          label: 'Taxable Amount',
                          format: (value) => formatAmount(value as string),
                      },
                      {
                          key: 'gst_amount',
                          label: 'GST',
                          format: (value) => formatAmount(value as string),
                      },
                      {
                          key: 'invoice_total',
                          label: 'Invoice Total',
                          format: (value) => formatAmount(value as string),
                      },
                  ],
              ).map((change) => ({ ...change, group: 'Financial impact' }))
            : [];
    const dateLabel = (value: unknown): string =>
        value ? formatDisplayDate(value as string) : '';

    const review: InvoiceConfirmationReview = {
        mode: 'edit',
        title: `Confirm Invoice Update — ${invoice.invoice_number}`,
        details: [
            { label: 'Invoice No.', value: invoice.invoice_number },
            {
                label: 'Invoice Date',
                value: invoiceDate ? formatDisplayDate(invoiceDate) : null,
            },
            {
                label: 'Payment Terms',
                value: dueDate
                    ? `Due ${formatDisplayDate(dueDate)}`
                    : 'Default credit period',
            },
            {
                label: 'Bilties',
                value: isCustom ? 'Custom invoice' : String(selected.length),
            },
        ],
        customer: preview?.billing_customer ?? {
            name: invoice.billing_customer_name,
            gstin: null,
            address: null,
            state: null,
        },
        supplier: preview
            ? {
                  gstin: preview.supplier_gstin ?? null,
                  state: preview.supplier_state ?? null,
              }
            : null,
        bilties: [],
        totals: preview,
        changes: [
            ...diffScalarFields(
                {
                    manual_invoice_number: invoice.manual_invoice_number ?? '',
                    invoice_date: invoice.invoice_date_iso ?? '',
                    due_date: invoice.due_date_iso ?? '',
                },
                {
                    manual_invoice_number: manualNumber,
                    invoice_date: invoiceDate,
                    due_date: dueDate,
                },
                [
                    {
                        key: 'manual_invoice_number',
                        label: 'Manual Invoice No.',
                    },
                    {
                        key: 'invoice_date',
                        label: 'Invoice Date',
                        format: dateLabel,
                    },
                    { key: 'due_date', label: 'Due Date', format: dateLabel },
                ],
            ),
            ...biltyChanges(),
            ...totalChanges(),
        ],
        editRemark: remark,
    };

    const handleBeforeSubmit = (): boolean => {
        if (!submitAllowed.current) {
            setConfirmErrors([]);
            setConfirmOpen(true);

            return false;
        }
        submitAllowed.current = false;

        return true;
    };

    return (
        <>
            <Head title={`Edit Invoice ${invoice.invoice_number}`} />
            <LrfPage
                title={`Edit Invoice ${invoice.invoice_number}`}
                subtitle={`Customer: ${invoice.billing_customer_name ?? '—'}`}
                backHref={urls.show}
                backLabel="Back to invoice"
            >
                <Form
                    id="broker-invoice-edit-form"
                    action={urls.update}
                    method="put"
                    className="space-y-3"
                    onBefore={handleBeforeSubmit}
                    onStart={() => setSubmitting(true)}
                    onFinish={() => setSubmitting(false)}
                    onSuccess={() => setConfirmOpen(false)}
                    onError={(errors) =>
                        setConfirmErrors([...new Set(Object.values(errors))])
                    }
                >
                    {({ processing, errors }) => (
                        <>
                            {!isCustom && eligibleWithMemo.length > 0 ? (
                                <LrfSection
                                    step={1}
                                    title="Delivered with Memo / POD"
                                    description="Select bilties included on this invoice."
                                    tone="route"
                                >
                                    <ReceiptChecklist
                                        receipts={eligibleWithMemo}
                                        selected={selected}
                                        onToggle={toggle}
                                    />
                                </LrfSection>
                            ) : null}

                            {!isCustom && eligibleWithoutMemo.length > 0 ? (
                                <LrfSection
                                    step={2}
                                    title="Delivered without Memo"
                                    description="Select memo-free deliveries included on this invoice."
                                    tone="goods"
                                >
                                    <ReceiptChecklist
                                        receipts={eligibleWithoutMemo}
                                        selected={selected}
                                        onToggle={toggle}
                                    />
                                </LrfSection>
                            ) : null}

                            <LrfSection
                                step={3}
                                title="Invoice details"
                                description="Manual reference, dates, and edit remark."
                                tone="optional"
                            >
                                {!isCustom
                                    ? selected.map((id) => (
                                          <input
                                              key={id}
                                              type="hidden"
                                              name="lorry_receipt_ids[]"
                                              value={id}
                                          />
                                      ))
                                    : null}

                                <div className="grid gap-4 md:grid-cols-3">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="manual_invoice_number">
                                            Manual invoice number
                                        </Label>
                                        <Input
                                            id="manual_invoice_number"
                                            name="manual_invoice_number"
                                            maxLength={64}
                                            value={manualNumber}
                                            onChange={(e) =>
                                                setManualNumber(e.target.value)
                                            }
                                            placeholder="Leave blank to clear"
                                        />
                                        <InputError
                                            message={
                                                errors.manual_invoice_number
                                            }
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="invoice_date" required>
                                            Invoice date
                                        </Label>
                                        <input
                                            id="invoice_date"
                                            type="date"
                                            name="invoice_date"
                                            required
                                            value={invoiceDate}
                                            onChange={(e) =>
                                                setInvoiceDate(e.target.value)
                                            }
                                            className="w-full rounded-md border border-border px-2 py-1.5 text-sm"
                                        />
                                        <InputError
                                            message={errors.invoice_date}
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="due_date">
                                            Due date
                                        </Label>
                                        <input
                                            id="due_date"
                                            type="date"
                                            name="due_date"
                                            value={dueDate}
                                            onChange={(e) =>
                                                setDueDate(e.target.value)
                                            }
                                            className="w-full rounded-md border border-border px-2 py-1.5 text-sm"
                                        />
                                        <InputError message={errors.due_date} />
                                    </div>
                                </div>

                                <div className="mt-4 space-y-1.5">
                                    <Label htmlFor="remark">Edit remark</Label>
                                    <Input
                                        id="remark"
                                        name="remark"
                                        value={remark}
                                        onChange={(e) =>
                                            setRemark(e.target.value)
                                        }
                                        placeholder="Optional reason for editing"
                                    />
                                    <InputError message={errors.remark} />
                                </div>

                                {preview ? (
                                    <div className="mt-4 rounded-lg border border-[#2D8CFF]/30 bg-[#2D8CFF]/5 p-4 text-sm">
                                        <h3 className="font-semibold text-[#2D8CFF]">
                                            Updated invoice preview
                                        </h3>
                                        <dl className="mt-2 grid grid-cols-3 gap-2">
                                            <div>
                                                <dt className="text-muted-foreground">
                                                    Taxable
                                                </dt>
                                                <dd>
                                                    {formatAmount(
                                                        preview.taxable_total,
                                                    )}
                                                </dd>
                                            </div>
                                            <div>
                                                <dt className="text-muted-foreground">
                                                    Total GST
                                                </dt>
                                                <dd>
                                                    {formatAmount(
                                                        preview.gst_amount,
                                                    )}
                                                </dd>
                                            </div>
                                            <div>
                                                <dt className="text-muted-foreground">
                                                    Invoice total
                                                </dt>
                                                <dd className="font-semibold">
                                                    {formatAmount(
                                                        preview.invoice_total,
                                                    )}
                                                </dd>
                                            </div>
                                        </dl>
                                    </div>
                                ) : null}

                                <InputError
                                    message={errors.lorry_receipt_ids}
                                />

                                <div className="mt-4 flex gap-2">
                                    <Button
                                        type="submit"
                                        disabled={
                                            processing ||
                                            (!isCustom && selected.length === 0)
                                        }
                                        className="bg-[#2FB36F] text-white hover:bg-[#279960]"
                                    >
                                        Save invoice
                                    </Button>
                                    <Button asChild variant="ghost">
                                        <Link href={urls.show}>Cancel</Link>
                                    </Button>
                                </div>
                            </LrfSection>
                        </>
                    )}
                </Form>

                <InvoiceConfirmationDialog
                    open={confirmOpen}
                    onOpenChange={setConfirmOpen}
                    review={review}
                    processing={submitting}
                    errors={confirmErrors}
                    onConfirm={() => {
                        submitAllowed.current = true;
                        setConfirmErrors([]);
                        const formElement = document.getElementById(
                            'broker-invoice-edit-form',
                        ) as HTMLFormElement | null;
                        formElement?.requestSubmit();
                    }}
                />
            </LrfPage>
        </>
    );
}
