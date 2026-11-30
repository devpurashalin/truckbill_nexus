import { Form, Head, Link } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { FormConfirmationDialog } from '@/components/form-confirmation/form-confirmation-dialog';
import type { FieldReview } from '@/components/form-confirmation/types';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    LrfPage,
    LrfSection,
} from '@/pages/branch/lorry-receipts/lr-form-sections';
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

type Preview = {
    freight_total: string | null;
    charges_total: string | null;
    shortage_damage_total: string | null;
    taxable_total: string | null;
    gst_amount: string | null;
    cgst_amount?: string | null;
    sgst_amount?: string | null;
    igst_amount?: string | null;
    invoice_total: string | null;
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
    const [reviewFields, setReviewFields] = useState<FieldReview[]>([]);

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

    const handleBeforeSubmit = (): boolean => {
        if (!submitAllowed.current) {
            setReviewFields([
                {
                    label: 'Invoice',
                    value: invoice.invoice_number,
                },
                {
                    label: 'Manual invoice #',
                    value: manualNumber || '— (Cleared)',
                },
                {
                    label: 'Invoice date',
                    value: invoiceDate || '—',
                },
                {
                    label: 'Due date',
                    value: dueDate || 'Default credit period',
                },
                {
                    label: 'Bilties selected',
                    value: isCustom ? 'Custom lines' : String(selected.length),
                },
                {
                    label: 'Invoice total',
                    value: formatAmount(
                        preview?.invoice_total ?? invoice.invoice_total,
                    ),
                },
            ]);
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

                <FormConfirmationDialog
                    open={confirmOpen}
                    onOpenChange={setConfirmOpen}
                    mode="edit"
                    title="Save changes to this customer invoice?"
                    description="Review updated invoice reference, dates, and selected Bilties before saving."
                    fields={reviewFields}
                    onConfirm={() => {
                        submitAllowed.current = true;
                        setConfirmOpen(false);
                        window.setTimeout(() => {
                            const formElement = document.getElementById(
                                'broker-invoice-edit-form',
                            ) as HTMLFormElement | null;
                            formElement?.requestSubmit();
                        }, 0);
                    }}
                />
            </LrfPage>
        </>
    );
}
