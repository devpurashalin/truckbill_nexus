import { Form, Head, Link, usePage } from '@inertiajs/react';
import { PageShell } from '@/components/page-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useMemo, useState } from 'react';
import { formatAmount } from '@/lib/display-format';

type Eligible = {
    id: string;
    lr_number: string;
    lr_date?: string | null;
    freight_total: string | null;
    billing_customer_name: string | null;
};

type Props = {
    preselectedLrId?: string | null;
    eligibleReceipts: Eligible[];
    chargeTypeOptions: Array<{ value: string; label: string }>;
    particularsOptions: Array<{ value: string; label: string }>;
    permissions?: {
        can_view_freight?: boolean;
    };
    sampleBanner: string;
};

function todayIsoLocal(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export default function TripInvoiceCreate({
    preselectedLrId,
    eligibleReceipts,
    chargeTypeOptions,
    particularsOptions,
    permissions,
    sampleBanner,
}: Props) {
    const { errors } = usePage<{ errors?: Record<string, string> }>().props;
    const mayViewFreight = permissions?.can_view_freight !== false;
    const [lorryReceiptId, setLorryReceiptId] = useState(preselectedLrId ?? '');
    const [charges, setCharges] = useState<
        Array<{ charge_type: string; description: string; amount: string }>
    >([]);

    const selectedReceipt = useMemo(
        () => eligibleReceipts.find((lr) => lr.id === lorryReceiptId) ?? null,
        [eligibleReceipts, lorryReceiptId],
    );

    return (
        <>
            <Head title="Create Customer Invoice (Own Fleet)" />
            <PageShell title="Individual customer invoice">
                <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    {sampleBanner}
                </p>
                <Form
                    action="/trip-invoices/individual"
                    method="post"
                    className="flex w-full min-w-0 flex-col gap-4"
                >
                    {({ processing }) => (
                        <>
                            <div className="flex flex-col gap-1.5">
                                <Label htmlFor="lorry_receipt_id" required>
                                    Completed Own Fleet LR
                                </Label>
                                <select
                                    id="lorry_receipt_id"
                                    name="lorry_receipt_id"
                                    required
                                    className="rounded-md border px-2 py-1 text-sm"
                                    value={lorryReceiptId}
                                    onChange={(e) =>
                                        setLorryReceiptId(e.target.value)
                                    }
                                >
                                    <option value="">Select…</option>
                                    {eligibleReceipts.map((lr) => (
                                        <option key={lr.id} value={lr.id}>
                                            {lr.lr_number} —{' '}
                                            {lr.billing_customer_name ?? '—'}
                                            {mayViewFreight && lr.freight_total
                                                ? ` (${formatAmount(lr.freight_total)})`
                                                : ''}
                                        </option>
                                    ))}
                                </select>
                                {errors?.lorry_receipt_id ? (
                                    <p className="text-xs text-destructive">
                                        {errors.lorry_receipt_id}
                                    </p>
                                ) : null}
                            </div>

                            {selectedReceipt ? (
                                <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                                    Customer:{' '}
                                    <strong>
                                        {selectedReceipt.billing_customer_name ??
                                            '—'}
                                    </strong>
                                    {selectedReceipt.lr_date
                                        ? ` · Date: ${selectedReceipt.lr_date}`
                                        : ''}
                                    {mayViewFreight &&
                                    selectedReceipt.freight_total
                                        ? ` · Freight: ${formatAmount(selectedReceipt.freight_total)}`
                                        : ''}
                                </div>
                            ) : null}

                            <div className="grid gap-4 md:grid-cols-2">
                                <div className="flex flex-col gap-1.5">
                                    <Label htmlFor="invoice_date">
                                        Invoice date
                                    </Label>
                                    <Input
                                        id="invoice_date"
                                        type="date"
                                        name="invoice_date"
                                        defaultValue={todayIsoLocal()}
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <Label htmlFor="particulars_mode">
                                        Particulars
                                    </Label>
                                    <select
                                        id="particulars_mode"
                                        name="particulars_mode"
                                        className="rounded-md border px-2 py-1 text-sm"
                                        defaultValue="separate_lines"
                                    >
                                        {particularsOptions.map((opt) => (
                                            <option
                                                key={opt.value}
                                                value={opt.value}
                                            >
                                                {opt.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {charges.map((charge, index) => (
                                <div
                                    key={index}
                                    className="grid gap-2 rounded border p-3 md:grid-cols-[1fr_1.5fr_1fr_auto]"
                                >
                                    <select
                                        name={`charges[${index}][charge_type]`}
                                        value={charge.charge_type}
                                        onChange={(e) =>
                                            setCharges((prev) =>
                                                prev.map((row, idx) =>
                                                    idx === index
                                                        ? {
                                                              ...row,
                                                              charge_type:
                                                                  e.target
                                                                      .value,
                                                          }
                                                        : row,
                                                ),
                                            )
                                        }
                                        className="rounded-md border px-2 py-1 text-sm"
                                    >
                                        {chargeTypeOptions.map((opt) => (
                                            <option
                                                key={opt.value}
                                                value={opt.value}
                                            >
                                                {opt.label}
                                            </option>
                                        ))}
                                    </select>
                                    <input
                                        name={`charges[${index}][description]`}
                                        placeholder="Description"
                                        value={charge.description}
                                        onChange={(e) =>
                                            setCharges((prev) =>
                                                prev.map((row, idx) =>
                                                    idx === index
                                                        ? {
                                                              ...row,
                                                              description:
                                                                  e.target
                                                                      .value,
                                                          }
                                                        : row,
                                                ),
                                            )
                                        }
                                        className="rounded-md border px-2 py-1 text-sm"
                                        required
                                    />
                                    <input
                                        name={`charges[${index}][amount]`}
                                        type="number"
                                        step="0.01"
                                        min="0.01"
                                        placeholder="Amount"
                                        value={charge.amount}
                                        onChange={(e) =>
                                            setCharges((prev) =>
                                                prev.map((row, idx) =>
                                                    idx === index
                                                        ? {
                                                              ...row,
                                                              amount: e.target
                                                                  .value,
                                                          }
                                                        : row,
                                                ),
                                            )
                                        }
                                        className="rounded-md border px-2 py-1 text-sm"
                                        required
                                    />
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() =>
                                            setCharges((prev) =>
                                                prev.filter(
                                                    (_, idx) => idx !== index,
                                                ),
                                            )
                                        }
                                    >
                                        Remove
                                    </Button>
                                </div>
                            ))}
                            <div>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() =>
                                        setCharges((prev) => [
                                            ...prev,
                                            {
                                                charge_type:
                                                    chargeTypeOptions[0]
                                                        ?.value ?? 'other',
                                                description: '',
                                                amount: '',
                                            },
                                        ])
                                    }
                                >
                                    Add charge
                                </Button>
                            </div>
                            <div className="flex gap-2">
                                <Button type="submit" disabled={processing}>
                                    Create invoice
                                </Button>
                                <Button asChild variant="ghost">
                                    <Link href="/trip-invoices">Back</Link>
                                </Button>
                            </div>
                        </>
                    )}
                </Form>
            </PageShell>
        </>
    );
}
