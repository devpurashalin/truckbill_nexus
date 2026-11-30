import { Form, Head, Link, router } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
    InvoiceConfirmationDialog,
    type InvoiceConfirmationReview,
    type InvoicePartyReview,
    type InvoiceTotalsReview,
} from '@/components/broker/invoice-confirmation-dialog';
import InputError from '@/components/input-error';
import {
    LrfPage,
    LrfSection,
} from '@/pages/branch/lorry-receipts/lr-form-sections';
import { SearchablePartySelect } from '@/components/searchable-party-select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDisplayDate, formatDisplayToday } from '@/lib/dates';
import { formatAmount, formatPercent } from '@/lib/display-format';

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
    supply_type?: string | null;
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
    filters: { billing_customer_party_id: string | null };
    billingCustomers: Array<{ id: string; name: string }>;
    creditDays?: number;
    eligibleWithMemo: EligibleLr[];
    eligibleWithoutMemo: EligibleLr[];
    permissions: { can_view_freight: boolean };
    urls: {
        index: string;
        store: string;
        preview: string;
        filter: string;
        parties_options?: string;
    };
};

function ReceiptChecklist({
    receipts,
    selected,
    onToggle,
    customerId,
}: {
    receipts: EligibleLr[];
    selected: string[];
    onToggle: (id: string) => void;
    customerId: string;
}) {
    const visible = useMemo(() => {
        if (!customerId) {
            return receipts;
        }

        return receipts.filter(
            (lr) => lr.billing_customer_party_id === customerId,
        );
    }, [receipts, customerId]);

    if (visible.length === 0) {
        return null;
    }

    return (
        <ul className="space-y-2">
            {visible.map((lr) => (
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
                            <br />
                            <span className="text-muted-foreground">
                                {lr.billing_customer_name ?? 'No customer'}{' '}
                                {lr.freight_total
                                    ? `· ${formatAmount(lr.freight_total)}`
                                    : ''}
                            </span>
                        </span>
                    </label>
                </li>
            ))}
        </ul>
    );
}

export default function BrokerInvoiceCreate({
    filters,
    billingCustomers,
    creditDays = 30,
    eligibleWithMemo,
    eligibleWithoutMemo,
    urls,
}: Props) {
    const [customerId, setCustomerId] = useState(
        filters.billing_customer_party_id ?? '',
    );
    const [selected, setSelected] = useState<string[]>([]);
    const [preview, setPreview] = useState<Preview | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const submitAllowed = useRef(false);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [confirmErrors, setConfirmErrors] = useState<string[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const [review, setReview] = useState<InvoiceConfirmationReview | null>(
        null,
    );

    const toggle = (id: string) => {
        setSelected((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
        );
    };

    useEffect(() => {
        if (selected.length === 0) {
            setPreview(null);

            return;
        }

        const token = document
            .querySelector('meta[name="csrf-token"]')
            ?.getAttribute('content');

        setPreviewLoading(true);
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
            .catch(() => setPreview(null))
            .finally(() => setPreviewLoading(false));
    }, [selected, urls.preview]);

    const allReceipts = useMemo(
        () => [...eligibleWithMemo, ...eligibleWithoutMemo],
        [eligibleWithMemo, eligibleWithoutMemo],
    );
    useEffect(() => {
        setSelected((prev) =>
            prev.filter((id) => {
                const lr = allReceipts.find((r) => r.id === id);
                if (!lr) {
                    return false;
                }
                if (!customerId) {
                    return true;
                }

                return lr.billing_customer_party_id === customerId;
            }),
        );
    }, [customerId, allReceipts]);

    const customerName =
        billingCustomers.find((row) => row.id === customerId)?.name ?? '—';

    const openConfirmation = (formElement: HTMLFormElement) => {
        const data = new FormData(formElement);
        const read = (key: string): string => {
            const value = data.get(key);

            return typeof value === 'string' ? value.trim() : '';
        };
        const invoiceDate = read('invoice_date');
        const dueDate = read('due_date');
        setReview({
            mode: 'create',
            title: 'Confirm Customer Invoice',
            details: [
                { label: 'Invoice No.', value: 'Assigned on issue' },
                {
                    label: 'Manual Invoice No.',
                    value: read('manual_invoice_number') || null,
                },
                {
                    label: 'Invoice Date',
                    value: invoiceDate
                        ? formatDisplayDate(invoiceDate)
                        : formatDisplayToday(),
                },
                {
                    label: 'Payment Terms',
                    value: dueDate
                        ? `Due ${formatDisplayDate(dueDate)}`
                        : `${creditDays} days credit`,
                },
            ],
            customer: preview?.billing_customer ?? {
                name: customerName,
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
            bilties: (preview?.lines ?? []).map((line) => ({
                id: line.lorry_receipt_id,
                lrNumber: line.lr_number,
                lrDate:
                    allReceipts.find((lr) => lr.id === line.lorry_receipt_id)
                        ?.lr_date ?? null,
                freight: line.freight_amount,
                charges: line.charges_amount,
                shortageDamage: line.shortage_damage_amount,
                lineTotal: line.line_total,
            })),
            totals: preview,
        });
        setConfirmErrors([]);
        setConfirmOpen(true);
    };

    const handleBeforeSubmit = (): boolean => {
        if (!submitAllowed.current) {
            const formElement = document.getElementById(
                'broker-invoice-create-form',
            ) as HTMLFormElement | null;
            if (formElement) {
                openConfirmation(formElement);
            }
            return false;
        }
        submitAllowed.current = false;
        return true;
    };

    return (
        <>
            <Head title="Create Broker Invoice" />
            <LrfPage
                title="Create Customer Invoice"
                subtitle="Select delivered bilties and issue a customer invoice."
                backHref={urls.index}
                backLabel="Invoices"
            >
                <LrfSection
                    step={1}
                    title="Customer filter"
                    description="Narrow eligible bilties by billing customer."
                    tone="receipt"
                >
                    <div className="max-w-md">
                        <SearchablePartySelect
                            id="billing_customer_filter"
                            name="billing_customer_filter"
                            label="Billing customer filter"
                            options={billingCustomers}
                            searchUrl={urls.parties_options}
                            role="customer"
                            value={customerId}
                            onValueChange={(value) => {
                                setCustomerId(value);
                                router.get(
                                    urls.filter,
                                    {
                                        billing_customer_party_id:
                                            value || undefined,
                                    },
                                    { preserveState: true },
                                );
                            }}
                            emptyMessage="No eligible Customers in this branch."
                        />
                    </div>
                </LrfSection>

                <Form
                    id="broker-invoice-create-form"
                    action={urls.store}
                    method="post"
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
                            {eligibleWithMemo.length > 0 ? (
                                <LrfSection
                                    step={2}
                                    title="Delivered with Memo / POD"
                                    description="Select bilties ready for billing."
                                    tone="route"
                                >
                                    <ReceiptChecklist
                                        receipts={eligibleWithMemo}
                                        selected={selected}
                                        onToggle={toggle}
                                        customerId={customerId}
                                    />
                                </LrfSection>
                            ) : null}

                            {eligibleWithoutMemo.length > 0 ? (
                                <LrfSection
                                    step={3}
                                    title="Delivered without Memo"
                                    description="Select memo-free deliveries for billing."
                                    tone="goods"
                                >
                                    <ReceiptChecklist
                                        receipts={eligibleWithoutMemo}
                                        selected={selected}
                                        onToggle={toggle}
                                        customerId={customerId}
                                    />
                                </LrfSection>
                            ) : null}

                            <LrfSection
                                step={4}
                                title="Invoice details"
                                description="Billing customer, date, and totals."
                                tone="optional"
                            >
                                {selected.map((id) => (
                                    <input
                                        key={id}
                                        type="hidden"
                                        name="lorry_receipt_ids[]"
                                        value={id}
                                    />
                                ))}

                                <SearchablePartySelect
                                    id="billing_customer_party_id"
                                    name="billing_customer_party_id"
                                    label="Billing customer"
                                    options={billingCustomers}
                                    searchUrl={urls.parties_options}
                                    role="customer"
                                    required
                                    value={customerId}
                                    onValueChange={setCustomerId}
                                    emptyMessage="No eligible Customers in this branch."
                                />

                                <div className="mt-4 grid gap-4 md:grid-cols-3">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="manual_invoice_number">
                                            Manual invoice number
                                        </Label>
                                        <Input
                                            id="manual_invoice_number"
                                            name="manual_invoice_number"
                                            maxLength={64}
                                            placeholder="Optional reference"
                                        />
                                        <InputError
                                            message={
                                                errors.manual_invoice_number
                                            }
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="invoice_date">
                                            Invoice date
                                        </Label>
                                        <input
                                            id="invoice_date"
                                            type="date"
                                            name="invoice_date"
                                            className="w-full rounded-md border border-border px-2 py-1.5 text-sm"
                                        />
                                        <InputError
                                            message={errors.invoice_date}
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="due_date">
                                            Due date (defaults +{creditDays}d)
                                        </Label>
                                        <input
                                            id="due_date"
                                            type="date"
                                            name="due_date"
                                            className="w-full rounded-md border border-border px-2 py-1.5 text-sm"
                                        />
                                        <InputError message={errors.due_date} />
                                    </div>
                                </div>

                                {preview && (
                                    <div className="mt-4 rounded-lg border border-[#2D8CFF]/30 bg-[#2D8CFF]/5 p-4 text-sm">
                                        <h3 className="font-semibold text-[#2D8CFF]">
                                            Freight preview
                                        </h3>
                                        <dl className="mt-2 grid grid-cols-2 gap-2">
                                            <div>
                                                <dt className="text-muted-foreground">
                                                    Freight
                                                </dt>
                                                <dd>
                                                    {previewLoading
                                                        ? '…'
                                                        : (preview.freight_total ??
                                                          '—')}
                                                </dd>
                                            </div>
                                            <div>
                                                <dt className="text-muted-foreground">
                                                    Charges
                                                </dt>
                                                <dd>
                                                    {preview.charges_total ??
                                                        '—'}
                                                </dd>
                                            </div>
                                            <div>
                                                <dt className="text-muted-foreground">
                                                    Shortage / damage
                                                </dt>
                                                <dd>
                                                    {preview.shortage_damage_total ??
                                                        '—'}
                                                </dd>
                                            </div>
                                            {preview.cgst_amount &&
                                            preview.cgst_amount !== '0.00' ? (
                                                <div>
                                                    <dt className="text-muted-foreground">
                                                        CGST
                                                        {preview.cgst_rate
                                                            ? ` (${formatPercent(preview.cgst_rate)})`
                                                            : ''}
                                                    </dt>
                                                    <dd>
                                                        {formatAmount(
                                                            preview.cgst_amount,
                                                        )}
                                                    </dd>
                                                </div>
                                            ) : null}
                                            {preview.sgst_amount &&
                                            preview.sgst_amount !== '0.00' ? (
                                                <div>
                                                    <dt className="text-muted-foreground">
                                                        SGST
                                                        {preview.sgst_rate
                                                            ? ` (${formatPercent(preview.sgst_rate)})`
                                                            : ''}
                                                    </dt>
                                                    <dd>
                                                        {formatAmount(
                                                            preview.sgst_amount,
                                                        )}
                                                    </dd>
                                                </div>
                                            ) : null}
                                            {preview.igst_amount &&
                                            preview.igst_amount !== '0.00' ? (
                                                <div>
                                                    <dt className="text-muted-foreground">
                                                        IGST
                                                        {preview.igst_rate
                                                            ? ` (${formatPercent(preview.igst_rate)})`
                                                            : ''}
                                                    </dt>
                                                    <dd>
                                                        {formatAmount(
                                                            preview.igst_amount,
                                                        )}
                                                    </dd>
                                                </div>
                                            ) : null}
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
                                            <div className="col-span-2">
                                                <dt className="text-muted-foreground">
                                                    Invoice total
                                                </dt>
                                                <dd className="text-lg font-semibold">
                                                    {preview.invoice_total ??
                                                        '—'}
                                                </dd>
                                            </div>
                                        </dl>
                                    </div>
                                )}

                                <div className="mt-4 flex gap-2">
                                    <Button
                                        type="submit"
                                        disabled={
                                            processing ||
                                            selected.length === 0 ||
                                            !customerId
                                        }
                                        className="bg-[#2FB36F] text-white hover:bg-[#279960]"
                                    >
                                        Issue invoice
                                    </Button>
                                    <Button asChild variant="ghost">
                                        <Link href={urls.index}>Back</Link>
                                    </Button>
                                </div>
                            </LrfSection>
                        </>
                    )}
                </Form>

                {review ? (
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
                                'broker-invoice-create-form',
                            ) as HTMLFormElement | null;
                            formElement?.requestSubmit();
                        }}
                    />
                ) : null}
            </LrfPage>
        </>
    );
}
