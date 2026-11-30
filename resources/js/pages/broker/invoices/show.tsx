import { Form, Head, Link } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { useRef, useState } from 'react';
import { AppIconAction } from '@/components/app-icon-action';
import { DetailTabPanel, DetailTabs } from '@/components/detail-tabs';
import {
    FbCompactTable,
    FbDetailCard,
    FbDetailLayout,
    FbDetailPage,
    FbFinancialSummary,
    FbInfoGrid,
    FbInfoItem,
} from '@/components/fb-detail';
import { toneWhenNonZero } from '@/lib/financial-tone';
import { FormConfirmationDialog } from '@/components/form-confirmation/form-confirmation-dialog';
import type { FieldReview } from '@/components/form-confirmation/types';
import InputError from '@/components/input-error';
import { WorkspaceStatusBadge } from '@/components/workspace-status-badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { formatAmount, formatPercent } from '@/lib/display-format';

type Props = {
    invoice: {
        id: string;
        invoice_number: string;
        manual_invoice_number?: string | null;
        custom_invoice_type?: string | null;
        custom_invoice_details?: Record<string, string | number | null> | null;
        remark?: string | null;
        status: string;
        payment_status: string;
        invoice_date: string | null;
        due_date?: string | null;
        effective_due_date?: string | null;
        billing_customer_name: string | null;
        taxable_total: string | null;
        gst_amount: string | null;
        cgst_amount?: string | null;
        sgst_amount?: string | null;
        igst_amount?: string | null;
        cgst_rate?: string | number | null;
        sgst_rate?: string | number | null;
        igst_rate?: string | number | null;
        supply_type?: string | null;
        tax_liability?: string | null;
        invoice_total: string | null;
        amount_received: string | null;
        customer_tds_amount: string | null;
        deduction_total?: string | null;
        settled_total?: string | null;
        balance_due: string | null;
        cancellation_remark: string | null;
        lines: Array<{
            id: string;
            lr_number: string;
            memo_number: string | null;
            pod_number: string | null;
            freight_amount: string | null;
            charges_amount: string | null;
            shortage_damage_amount: string | null;
            line_total: string | null;
        }>;
        payments: Array<{
            id: string;
            payment_date: string | null;
            payment_mode: string | null;
            amount_received: string | null;
            tds_amount: string | null;
            deduction_amount: string | null;
            deduction_reason?: string | null;
            reference_number: string | null;
            remark: string | null;
        }>;
    };
    permissions: {
        can_edit?: boolean;
        can_delete?: boolean;
        can_cancel: boolean;
        can_record_payment: boolean;
        can_print?: boolean;
        can_view_freight: boolean;
    };
    bankCashAccounts: Array<{ id: string; label: string }>;
    urls: {
        index: string;
        edit?: string;
        destroy?: string;
        cancel: string;
        payment: string;
        print?: string;
    };
};

export default function BrokerInvoiceShow({
    invoice,
    permissions,
    bankCashAccounts,
    urls,
}: Props) {
    const cancelled = invoice.status === 'cancelled';
    const [tab, setTab] = useState('lines');
    const balanceNumber = Number(invoice.balance_due ?? NaN);
    const balanceDueFlag = Number.isFinite(balanceNumber) && balanceNumber > 0;
    const cleared = Number.isFinite(balanceNumber) && balanceNumber <= 0;

    return (
        <>
            <Head title={`Invoice ${invoice.invoice_number}`} />
            <FbDetailPage title={`Invoice ${invoice.invoice_number}`}>
                {invoice.cancellation_remark ? (
                    <div
                        className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
                        role="alert"
                    >
                        <strong>Cancelled invoice</strong>
                        <div className="text-xs">
                            {invoice.cancellation_remark}
                        </div>
                    </div>
                ) : null}

                <FbDetailLayout
                    main={
                        <>
                            <FbDetailCard
                                title={`Customer Invoice (${invoice.invoice_number})`}
                                badges={
                                    <>
                                        <WorkspaceStatusBadge
                                            status={invoice.status}
                                        />
                                        <WorkspaceStatusBadge
                                            status={invoice.payment_status}
                                        />
                                    </>
                                }
                                actions={
                                    <>
                                        <AppIconAction
                                            icon={ArrowLeft}
                                            label="All invoices"
                                            href={urls.index}
                                            variant="outline"
                                            size="sm"
                                        />
                                        {permissions.can_edit && urls.edit ? (
                                            <Button
                                                asChild
                                                variant="outline"
                                                size="sm"
                                            >
                                                <Link href={urls.edit}>
                                                    Edit invoice
                                                </Link>
                                            </Button>
                                        ) : null}
                                        {permissions.can_print && urls.print ? (
                                            <Button
                                                asChild
                                                variant="info"
                                                size="sm"
                                            >
                                                <Link href={urls.print}>
                                                    Print / Preview
                                                </Link>
                                            </Button>
                                        ) : null}
                                    </>
                                }
                            >
                                <FbInfoGrid>
                                    <FbInfoItem
                                        label="Customer"
                                        value={invoice.billing_customer_name}
                                        accent
                                    />
                                    <FbInfoItem
                                        label="Manual invoice #"
                                        value={invoice.manual_invoice_number}
                                    />
                                    <FbInfoItem
                                        label="Invoice date"
                                        value={invoice.invoice_date}
                                    />
                                    <FbInfoItem
                                        label="Due date"
                                        value={
                                            invoice.effective_due_date ??
                                            invoice.due_date ??
                                            null
                                        }
                                    />
                                </FbInfoGrid>
                            </FbDetailCard>

                            {invoice.custom_invoice_type ? (
                                <FbDetailCard title="Custom invoice details">
                                    <FbInfoGrid>
                                        <FbInfoItem
                                            label="Type"
                                            value={
                                                invoice.custom_invoice_type ===
                                                'rate_difference'
                                                    ? 'Rate Difference'
                                                    : 'Shortage / Damage'
                                            }
                                        />
                                        {invoice.custom_invoice_details
                                            ?.lr_number ? (
                                            <FbInfoItem
                                                label="LR No."
                                                value={String(
                                                    invoice
                                                        .custom_invoice_details
                                                        .lr_number,
                                                )}
                                            />
                                        ) : null}
                                        {invoice.custom_invoice_details
                                            ?.portal_rate ? (
                                            <FbInfoItem
                                                label="Portal Rate"
                                                value={String(
                                                    invoice
                                                        .custom_invoice_details
                                                        .portal_rate,
                                                )}
                                            />
                                        ) : null}
                                        {invoice.custom_invoice_details
                                            ?.diff ? (
                                            <FbInfoItem
                                                label="Diff"
                                                value={String(
                                                    invoice
                                                        .custom_invoice_details
                                                        .diff,
                                                )}
                                            />
                                        ) : null}
                                        {invoice.custom_invoice_details
                                            ?.damage_qty ? (
                                            <FbInfoItem
                                                label="Damage Qty"
                                                value={String(
                                                    invoice
                                                        .custom_invoice_details
                                                        .damage_qty,
                                                )}
                                            />
                                        ) : null}
                                        {invoice.custom_invoice_details
                                            ?.damage_rate ? (
                                            <FbInfoItem
                                                label="Damage Rate"
                                                value={String(
                                                    invoice
                                                        .custom_invoice_details
                                                        .damage_rate,
                                                )}
                                            />
                                        ) : null}
                                        {invoice.custom_invoice_details
                                            ?.shortage_qty ? (
                                            <FbInfoItem
                                                label="Shortage Qty"
                                                value={String(
                                                    invoice
                                                        .custom_invoice_details
                                                        .shortage_qty,
                                                )}
                                            />
                                        ) : null}
                                        {invoice.remark ? (
                                            <FbInfoItem
                                                label="Remark"
                                                value={invoice.remark}
                                                full
                                            />
                                        ) : null}
                                    </FbInfoGrid>
                                </FbDetailCard>
                            ) : null}

                            <FbDetailCard title="Tax Breakup">
                                <FbInfoGrid>
                                    <FbInfoItem
                                        label="Base Amount (Taxable)"
                                        value={formatAmount(
                                            invoice.taxable_total,
                                        )}
                                    />
                                    <FbInfoItem
                                        label={`CGST${invoice.cgst_rate ? ` (${formatPercent(invoice.cgst_rate)})` : ''}`}
                                        value={formatAmount(
                                            invoice.cgst_amount ?? '0.00',
                                        )}
                                    />
                                    <FbInfoItem
                                        label={`SGST${invoice.sgst_rate ? ` (${formatPercent(invoice.sgst_rate)})` : ''}`}
                                        value={formatAmount(
                                            invoice.sgst_amount ?? '0.00',
                                        )}
                                    />
                                    <FbInfoItem
                                        label={`IGST${invoice.igst_rate ? ` (${formatPercent(invoice.igst_rate)})` : ''}`}
                                        value={formatAmount(
                                            invoice.igst_amount ?? '0.00',
                                        )}
                                    />
                                    <FbInfoItem
                                        label="Total GST"
                                        value={formatAmount(invoice.gst_amount)}
                                    />
                                    <FbInfoItem
                                        label="Net Amount (After GST)"
                                        value={formatAmount(
                                            invoice.invoice_total,
                                        )}
                                        accent
                                    />
                                </FbInfoGrid>
                            </FbDetailCard>

                            <DetailTabs
                                tabs={[
                                    {
                                        id: 'lines',
                                        label: 'LR lines',
                                        count: invoice.lines.length,
                                    },
                                    {
                                        id: 'payments',
                                        label: 'Payments',
                                        count: invoice.payments.length,
                                    },
                                ]}
                                activeId={tab}
                                onChange={setTab}
                            >
                                <DetailTabPanel id="lines" activeId={tab}>
                                    <FbCompactTable
                                        title="Invoice lines"
                                        count={invoice.lines.length}
                                        headers={['LR', 'Memo', 'Line total']}
                                        empty="No LR lines on this invoice."
                                    >
                                        {invoice.lines.map((line) => (
                                            <tr key={line.id}>
                                                <td className="px-3 py-2">
                                                    {line.lr_number}
                                                </td>
                                                <td className="px-3 py-2">
                                                    {line.memo_number ?? '—'}
                                                </td>
                                                <td className="px-3 py-2 text-right tabular-nums">
                                                    {formatAmount(
                                                        line.line_total,
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </FbCompactTable>
                                </DetailTabPanel>
                                <DetailTabPanel id="payments" activeId={tab}>
                                    <PaymentsPanel
                                        invoice={invoice}
                                        permissions={permissions}
                                        bankCashAccounts={bankCashAccounts}
                                        urls={urls}
                                        cancelled={cancelled}
                                    />
                                </DetailTabPanel>
                            </DetailTabs>

                            {permissions.can_cancel ? (
                                <FbDetailCard title="Cancel invoice">
                                    <Form
                                        action={urls.cancel}
                                        method="post"
                                        className="space-y-3 px-4 py-3"
                                    >
                                        {({ processing }) => (
                                            <>
                                                <div className="space-y-1.5">
                                                    <Label
                                                        htmlFor="cancellation_remark"
                                                        required
                                                    >
                                                        Reason
                                                    </Label>
                                                    <textarea
                                                        id="cancellation_remark"
                                                        name="cancellation_remark"
                                                        required
                                                        rows={3}
                                                        className="w-full rounded-md border border-border px-2 py-1.5 text-sm"
                                                    />
                                                </div>
                                                <Button
                                                    type="submit"
                                                    variant="destructive"
                                                    disabled={processing}
                                                >
                                                    Cancel invoice
                                                </Button>
                                            </>
                                        )}
                                    </Form>
                                </FbDetailCard>
                            ) : null}
                            {permissions.can_delete && urls.destroy ? (
                                <FbDetailCard title="Delete invoice">
                                    <Form
                                        action={urls.destroy}
                                        method="delete"
                                        className="space-y-3 px-4 py-3"
                                    >
                                        {({ processing }) => (
                                            <>
                                                <div className="space-y-1.5">
                                                    <Label
                                                        htmlFor="delete_remark"
                                                        required
                                                    >
                                                        Delete remark
                                                    </Label>
                                                    <textarea
                                                        id="delete_remark"
                                                        name="delete_remark"
                                                        required
                                                        rows={2}
                                                        className="w-full rounded-md border border-border px-2 py-1.5 text-sm"
                                                    />
                                                </div>
                                                <Button
                                                    type="submit"
                                                    variant="destructive"
                                                    disabled={processing}
                                                >
                                                    Delete invoice
                                                </Button>
                                            </>
                                        )}
                                    </Form>
                                </FbDetailCard>
                            ) : null}
                        </>
                    }
                    side={
                        <FbFinancialSummary
                            balanceDue={balanceDueFlag}
                            cleared={cleared}
                            trAmount={formatAmount(invoice.invoice_total)}
                            deductions={formatAmount(
                                invoice.customer_tds_amount,
                            )}
                            balance={formatAmount(invoice.balance_due)}
                            rows={[
                                {
                                    label: 'Received',
                                    value: formatAmount(
                                        invoice.amount_received,
                                    ),
                                    tone: toneWhenNonZero(
                                        invoice.amount_received,
                                        'positive',
                                    ),
                                },
                                {
                                    label: 'Customer TDS',
                                    value: formatAmount(
                                        invoice.customer_tds_amount,
                                    ),
                                    tone: toneWhenNonZero(
                                        invoice.customer_tds_amount,
                                        'warning',
                                    ),
                                },
                                {
                                    label: 'Taxable',
                                    value: formatAmount(invoice.taxable_total),
                                },
                                {
                                    label: 'GST',
                                    value: formatAmount(invoice.gst_amount),
                                    tone: 'info',
                                },
                            ]}
                        />
                    }
                />
            </FbDetailPage>
        </>
    );
}

function PaymentsPanel({
    invoice,
    permissions,
    bankCashAccounts,
    urls,
    cancelled,
}: {
    invoice: Props['invoice'];
    permissions: Props['permissions'];
    bankCashAccounts: Props['bankCashAccounts'];
    urls: Props['urls'];
    cancelled: boolean;
}) {
    const submitAllowed = useRef(false);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [reviewFields, setReviewFields] = useState<FieldReview[]>([]);

    const openConfirmation = (form: HTMLFormElement) => {
        const data = new FormData(form);
        const read = (key: string, fallback: string): string => {
            const value = data.get(key);
            return typeof value === 'string' ? value : fallback;
        };
        setReviewFields([
            {
                label: 'Invoice',
                value: invoice.invoice_number,
            },
            {
                label: 'Invoice total',
                value: formatAmount(invoice.invoice_total),
            },
            {
                label: 'Current outstanding',
                value: formatAmount(invoice.balance_due),
            },
            { label: 'Proposed receipt', value: read('amount_received', '—') },
            { label: 'Customer TDS', value: read('tds_amount', '0') },
            { label: 'Deduction', value: read('deduction_amount', '0') },
        ]);
        setConfirmOpen(true);
    };

    return (
        <div className="space-y-6">
            <div className="overflow-x-auto rounded-lg border border-border">
                <table className="min-w-full text-sm">
                    <thead className="bg-muted/50 text-left text-xs text-muted-foreground uppercase">
                        <tr>
                            <th className="px-3 py-2">Date</th>
                            <th className="px-3 py-2">Mode</th>
                            <th className="px-3 py-2">Received</th>
                            <th className="px-3 py-2">TDS</th>
                            <th className="px-3 py-2">Deduction</th>
                            <th className="px-3 py-2">Reference</th>
                        </tr>
                    </thead>
                    <tbody>
                        {invoice.payments.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={6}
                                    className="px-3 py-6 text-center text-muted-foreground"
                                >
                                    No payments recorded.
                                </td>
                            </tr>
                        ) : (
                            invoice.payments.map((p) => (
                                <tr
                                    key={p.id}
                                    className="border-t border-border"
                                >
                                    <td className="px-3 py-2">
                                        {p.payment_date ?? '—'}
                                    </td>
                                    <td className="px-3 py-2">
                                        {p.payment_mode ?? '—'}
                                    </td>
                                    <td className="px-3 py-2">
                                        {formatAmount(p.amount_received)}
                                    </td>
                                    <td className="px-3 py-2">
                                        {formatAmount(p.tds_amount)}
                                    </td>
                                    <td className="px-3 py-2">
                                        {formatAmount(
                                            p.deduction_amount ?? '0.00',
                                        )}
                                        {p.deduction_reason
                                            ? ` (${p.deduction_reason})`
                                            : ''}
                                    </td>
                                    <td className="px-3 py-2">
                                        {p.reference_number ?? '—'}
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {permissions.can_record_payment && !cancelled && (
                <Form
                    id="broker-invoice-payment-form"
                    action={urls.payment}
                    method="post"
                    className="grid max-w-xl gap-3 rounded-lg border border-border p-4"
                    onBefore={() => {
                        if (!submitAllowed.current) {
                            openConfirmation(
                                document.getElementById(
                                    'broker-invoice-payment-form',
                                ) as HTMLFormElement,
                            );
                            return false;
                        }
                        submitAllowed.current = false;
                        return true;
                    }}
                >
                    {({ processing, errors }) => (
                        <>
                            <div className="flex items-center justify-between">
                                <h3 className="text-sm font-semibold">
                                    Record payment
                                </h3>
                                <span className="text-xs font-medium text-muted-foreground">
                                    Remaining Balance:{' '}
                                    {formatAmount(
                                        invoice.balance_due ?? '0.00',
                                    )}
                                </span>
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="amount_received" required>
                                    Amount received
                                </Label>
                                <input
                                    id="amount_received"
                                    name="amount_received"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    max={invoice.balance_due ?? undefined}
                                    defaultValue={invoice.balance_due ?? ''}
                                    required
                                    className="w-full rounded-md border border-border px-2 py-1.5 text-sm"
                                />
                                <InputError message={errors.amount_received} />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="tds_amount">Customer TDS</Label>
                                <input
                                    id="tds_amount"
                                    name="tds_amount"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    defaultValue="0"
                                    className="w-full rounded-md border border-border px-2 py-1.5 text-sm"
                                />
                                <InputError message={errors.tds_amount} />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="deduction_amount">
                                    Deduction
                                </Label>
                                <input
                                    id="deduction_amount"
                                    name="deduction_amount"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    defaultValue="0"
                                    className="w-full rounded-md border border-border px-2 py-1.5 text-sm"
                                />
                                <InputError message={errors.deduction_amount} />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="deduction_reason">
                                    Deduction reason
                                </Label>
                                <input
                                    id="deduction_reason"
                                    name="deduction_reason"
                                    className="w-full rounded-md border border-border px-2 py-1.5 text-sm"
                                />
                                <InputError message={errors.deduction_reason} />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="payment_mode">
                                    Payment mode
                                </Label>
                                <input
                                    id="payment_mode"
                                    name="payment_mode"
                                    className="w-full rounded-md border border-border px-2 py-1.5 text-sm"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="bank_cash_account_id">
                                    Bank / cash account
                                </Label>
                                <select
                                    id="bank_cash_account_id"
                                    name="bank_cash_account_id"
                                    className="w-full rounded-md border border-border px-2 py-1.5 text-sm"
                                >
                                    <option value="">Optional</option>
                                    {bankCashAccounts.map((a) => (
                                        <option key={a.id} value={a.id}>
                                            {a.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="reference">Reference</Label>
                                <input
                                    id="reference"
                                    name="reference"
                                    className="w-full rounded-md border border-border px-2 py-1.5 text-sm"
                                />
                            </div>
                            <Button
                                type="submit"
                                disabled={processing}
                                className="bg-[#2D8CFF] text-white hover:bg-[#2573d9]"
                            >
                                Save payment
                            </Button>
                        </>
                    )}
                </Form>
            )}

            <FormConfirmationDialog
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                mode="create"
                title="Record this customer receipt?"
                description="Review invoice outstanding and proposed payment before submitting."
                fields={reviewFields}
                onConfirm={() => {
                    submitAllowed.current = true;
                    setConfirmOpen(false);
                    window.setTimeout(() => {
                        const formElement = document.getElementById(
                            'broker-invoice-payment-form',
                        ) as HTMLFormElement | null;
                        formElement?.requestSubmit();
                    }, 0);
                }}
            />
        </div>
    );
}
