import { Building2, FileText, Layers } from 'lucide-react';
import type { ReactNode } from 'react';
import { ChangeComparisonTable } from '@/components/form-confirmation/change-comparison-table';
import { ConfirmationDataTable } from '@/components/form-confirmation/confirmation-data-table';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationSummaryCards,
    FinancialValue,
    type ConfirmationSummaryItem,
} from '@/components/form-confirmation/confirmation-financials';
import {
    ConfirmationEditRemark,
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationNotice,
    ConfirmationSection,
    type ConfirmationInfoItem,
} from '@/components/form-confirmation/confirmation-layout';
import type { ChangeReview } from '@/components/form-confirmation/types';
import { formatPercent } from '@/lib/display-format';

/** Server-calculated invoice totals (freight-gated amounts arrive as null). */
export type InvoiceTotalsReview = {
    freight_total: string | null;
    charges_total: string | null;
    shortage_damage_total: string | null;
    taxable_total: string | null;
    gst_amount: string | null;
    cgst_amount?: string | null;
    sgst_amount?: string | null;
    igst_amount?: string | null;
    cgst_rate?: string | number | null;
    sgst_rate?: string | number | null;
    igst_rate?: string | number | null;
    tax_liability?: string | null;
    invoice_total: string | null;
};

export type InvoicePartyReview = {
    name: string | null;
    gstin: string | null;
    address: string | null;
    state: string | null;
};

export type InvoiceBiltyReview = {
    id: string;
    lrNumber: string;
    lrDate: string | null;
    freight: string | null;
    charges: string | null;
    shortageDamage: string | null;
    lineTotal: string | null;
};

export type InvoiceConfirmationReview = {
    mode: 'create' | 'edit';
    title: string;
    details: ConfirmationInfoItem[];
    customer: InvoicePartyReview | null;
    supplier: { gstin: string | null; state: string | null } | null;
    bilties: InvoiceBiltyReview[];
    totals: InvoiceTotalsReview | null;
    /** Shown when totals are calculated only on issue (e.g. custom invoices). */
    totalsNotice?: string;
    changes?: ChangeReview[];
    editRemark?: string;
};

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    review: InvoiceConfirmationReview;
    processing: boolean;
    errors: string[];
    onConfirm: () => void;
    children?: ReactNode;
};

const BILTIES_PAGE_SIZE = 6;

const isPositive = (value: string | null | undefined): boolean =>
    Number(value ?? 0) > 0;

/** Customer invoice create / edit confirmation (Rules §49). */
export function InvoiceConfirmationDialog({
    open,
    onOpenChange,
    review,
    processing,
    errors,
    onConfirm,
    children,
}: Props) {
    const isEdit = review.mode === 'edit';

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone={isEdit ? 'update' : 'create'}
            size={isEdit ? 'large' : 'xl'}
            title={review.title}
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The invoice"
                        errors={errors}
                    />
                ) : undefined
            }
            onConfirm={() => onConfirm()}
        >
            <ConfirmationSection
                title="Invoice"
                icon={FileText}
                tone="business"
            >
                <ConfirmationInfoGrid columns={4} items={review.details} />
            </ConfirmationSection>
            {review.customer || review.supplier ? (
                <ConfirmationSection
                    title="Billing & GST"
                    icon={Building2}
                    tone="neutral"
                >
                    <ConfirmationInfoGrid
                        columns={3}
                        items={[
                            {
                                label: 'Billing Customer',
                                value: review.customer?.name,
                            },
                            {
                                label: 'Customer GSTIN',
                                value: review.customer?.gstin,
                            },
                            {
                                label: 'Supplier GSTIN',
                                value: review.supplier?.gstin,
                            },
                            {
                                label: 'Billing Address',
                                value:
                                    [
                                        review.customer?.address,
                                        review.customer?.state,
                                    ]
                                        .filter(Boolean)
                                        .join(', ') || null,
                            },
                            {
                                label: 'Supplier State',
                                value: review.supplier?.state,
                            },
                        ]}
                    />
                </ConfirmationSection>
            ) : null}
            {children}
            {isEdit && review.changes ? (
                review.changes.length > 0 ? (
                    <ChangeComparisonTable changes={review.changes} />
                ) : (
                    <p className="text-sm text-muted-foreground">
                        No field changes detected.
                    </p>
                )
            ) : null}
            {review.bilties.length > 0 ? (
                <ConfirmationSection
                    title={`Selected Bilties (${review.bilties.length})`}
                    icon={Layers}
                    tone="route"
                >
                    <BiltiesTable bilties={review.bilties} />
                </ConfirmationSection>
            ) : null}
            {review.totals ? (
                <ConfirmationSummaryCards
                    testId="invoice-summary"
                    items={totalsSummary(review.totals)}
                />
            ) : null}
            {review.totalsNotice ? (
                <ConfirmationNotice
                    tone="info"
                    title="Totals"
                    testId="invoice-totals-notice"
                    items={[review.totalsNotice]}
                />
            ) : null}
            {review.totals?.tax_liability === 'rcm' ? (
                <ConfirmationNotice
                    tone="warning"
                    title="Reverse charge"
                    items={[
                        'GST is payable by the customer under reverse charge and is not added to the invoice total.',
                    ]}
                />
            ) : null}
            {isEdit && review.editRemark !== undefined ? (
                <ConfirmationEditRemark remark={review.editRemark} />
            ) : null}
        </ConfirmationDialog>
    );
}

function BiltiesTable({ bilties }: { bilties: InvoiceBiltyReview[] }) {
    return (
        <ConfirmationDataTable
            caption="Bilties on this invoice"
            testId="invoice-bilties-review"
            rows={bilties}
            rowKey={(row) => row.id}
            pageSize={BILTIES_PAGE_SIZE}
            columns={[
                {
                    key: 'bilty',
                    header: 'Bilty No.',
                    render: (row) => (
                        <>
                            <span className="font-semibold">
                                {row.lrNumber}
                            </span>
                            {row.lrDate ? (
                                <span className="block text-xs text-muted-foreground">
                                    {row.lrDate}
                                </span>
                            ) : null}
                        </>
                    ),
                },
                {
                    key: 'freight',
                    header: 'Freight',
                    align: 'right',
                    render: (row) => (
                        <FinancialValue
                            value={row.freight}
                            role="customerFreight"
                        />
                    ),
                },
                {
                    key: 'charges',
                    header: 'Charges',
                    align: 'right',
                    render: (row) => <FinancialValue value={row.charges} />,
                },
                {
                    key: 'shortage',
                    header: 'Shortage / Damage',
                    align: 'right',
                    render: (row) => (
                        <FinancialValue
                            value={row.shortageDamage}
                            role={
                                isPositive(row.shortageDamage)
                                    ? 'deduction'
                                    : 'neutral'
                            }
                        />
                    ),
                },
                {
                    key: 'total',
                    header: 'Line Total',
                    align: 'right',
                    render: (row) => (
                        <FinancialValue value={row.lineTotal} role="total" />
                    ),
                },
            ]}
        />
    );
}

function gstLabel(
    name: string,
    rate: string | number | null | undefined,
): string {
    return rate ? `${name} (${formatPercent(rate)})` : name;
}

function totalsSummary(totals: InvoiceTotalsReview): ConfirmationSummaryItem[] {
    const items: ConfirmationSummaryItem[] = [
        {
            label: 'Freight',
            value: totals.freight_total,
            role: 'customerFreight',
        },
        { label: 'Charges', value: totals.charges_total },
    ];
    if (isPositive(totals.shortage_damage_total)) {
        items.push({
            label: 'Shortage / Damage',
            value: totals.shortage_damage_total,
            role: 'deduction',
        });
    }
    items.push({ label: 'Taxable Amount', value: totals.taxable_total });
    if (isPositive(totals.igst_amount)) {
        items.push({
            label: gstLabel('IGST', totals.igst_rate),
            value: totals.igst_amount,
            role: 'gst',
        });
    } else if (
        isPositive(totals.cgst_amount) ||
        isPositive(totals.sgst_amount)
    ) {
        items.push({
            label: `${gstLabel('CGST', totals.cgst_rate)} + ${gstLabel('SGST', totals.sgst_rate)}`,
            value: totals.gst_amount,
            role: 'gst',
        });
    } else {
        items.push({ label: 'GST', value: totals.gst_amount, role: 'gst' });
    }
    items.push({
        label: 'Invoice Total',
        value: totals.invoice_total,
        role: 'total',
    });

    return items;
}
