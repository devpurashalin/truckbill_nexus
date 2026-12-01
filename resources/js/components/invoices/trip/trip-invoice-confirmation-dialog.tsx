import type { Errors } from '@inertiajs/core';
import { FileText, IndianRupee, ReceiptText, Truck } from 'lucide-react';
import { FinancialValue } from '@/components/form-confirmation/confirmation-financials';
import { ConfirmationDataTable } from '@/components/form-confirmation/confirmation-data-table';
import type { ConfirmationColumn } from '@/components/form-confirmation/confirmation-data-table';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationSection,
} from '@/components/form-confirmation/confirmation-layout';
import {
    FtlFinancialSummaryList,
    ftlSupplyLabel,
} from '@/components/invoices/ftl/ftl-invoice-summary';
import { errorMessages } from '@/components/form-confirmation/use-confirmation-visit';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDisplayDate } from '@/lib/dates';
import { formatAmount, formatKgAsMt } from '@/lib/display-format';
import {
    useTripInvoicePreview,
    type TripInvoicePreview,
    type TripInvoicePreviewBilty,
    type TripInvoicePreviewRequest,
} from './use-trip-invoice-preview';

/** Rows per page keep the review inside the viewport at 1280×800 (Rules §49). */
const BILTY_PAGE_SIZE = 5;

function biltyColumns(
    canViewFreight: boolean,
): ConfirmationColumn<TripInvoicePreviewBilty>[] {
    const columns: ConfirmationColumn<TripInvoicePreviewBilty>[] = [
        {
            key: 'lr',
            header: 'Bilty No',
            render: (row) => (
                <span className="font-medium whitespace-nowrap">
                    {row.lr_number}
                </span>
            ),
        },
        {
            key: 'date',
            header: 'Bilty Date',
            render: (row) => (
                <span className="whitespace-nowrap">
                    {formatDisplayDate(row.lr_date)}
                </span>
            ),
        },
        {
            key: 'truck',
            header: 'Trip Truck',
            render: (row) => row.vehicle_number ?? '—',
        },
        {
            key: 'route',
            header: 'From → To',
            render: (row) => (
                <span className="whitespace-nowrap">
                    {row.from ?? '—'} → {row.to ?? '—'}
                </span>
            ),
        },
        {
            key: 'weight',
            header: 'Charged Weight',
            align: 'right',
            render: (row) => formatKgAsMt(row.charged_weight_kg),
        },
    ];

    if (canViewFreight) {
        columns.push({
            key: 'freight',
            header: 'Freight',
            align: 'right',
            render: (row) => (
                <FinancialValue value={row.freight} role="customerFreight" />
            ),
        });
    }

    return columns;
}

function TripInvoiceReview({
    preview,
    invoiceType,
    invoiceDate,
    particularsLabel,
    canViewFreight,
}: {
    preview: TripInvoicePreview;
    invoiceType: 'individual' | 'consolidated';
    invoiceDate: string;
    particularsLabel: string;
    canViewFreight: boolean;
}) {
    const { customer, totals } = preview;

    return (
        <div className="space-y-3" data-testid="trip-invoice-confirmation">
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <ConfirmationSection
                    title="Invoice Information"
                    icon={FileText}
                    tone="business"
                >
                    <ConfirmationInfoGrid
                        columns={3}
                        items={[
                            {
                                label: 'Invoice Number',
                                value: 'Generated on save',
                            },
                            {
                                label: 'Invoice Date',
                                value: formatDisplayDate(invoiceDate),
                            },
                            {
                                label: 'Invoice Type',
                                value:
                                    invoiceType === 'consolidated'
                                        ? 'Consolidated'
                                        : 'Individual',
                            },
                            { label: 'Customer', value: customer.name },
                            {
                                label: 'Customer GSTIN',
                                value: customer.gstin ?? '',
                            },
                            { label: 'Supply', value: ftlSupplyLabel(totals) },
                            { label: 'Particulars', value: particularsLabel },
                            {
                                label: 'Billing Address',
                                value:
                                    [
                                        customer.address,
                                        customer.city,
                                        customer.state,
                                    ]
                                        .filter(Boolean)
                                        .join(', ') || '',
                                span: 'full',
                            },
                        ]}
                    />
                </ConfirmationSection>
                <ConfirmationSection
                    title="Financial Summary"
                    icon={IndianRupee}
                    tone="financial"
                >
                    <FtlFinancialSummaryList
                        totals={totals}
                        canViewFreight={canViewFreight}
                    />
                </ConfirmationSection>
            </div>
            <ConfirmationSection title="Trip Bilties" icon={Truck} tone="route">
                <ConfirmationDataTable
                    columns={biltyColumns(canViewFreight)}
                    rows={preview.bilties}
                    rowKey={(row) => row.id}
                    pageSize={BILTY_PAGE_SIZE}
                    caption="Trip Bilties"
                    testId="trip-invoice-confirmation-bilties"
                />
            </ConfirmationSection>
            {preview.charges.length > 0 ? (
                <ConfirmationSection
                    title="Additional Charges"
                    icon={ReceiptText}
                    tone="financial"
                >
                    <ConfirmationDataTable
                        columns={[
                            {
                                key: 'type',
                                header: 'Charge',
                                render: (row) => row.label,
                            },
                            {
                                key: 'description',
                                header: 'Description',
                                render: (row) => row.description,
                            },
                            ...(canViewFreight
                                ? [
                                      {
                                          key: 'amount',
                                          header: 'Amount',
                                          align: 'right' as const,
                                          render: (
                                              row: TripInvoicePreview['charges'][number],
                                          ) => formatAmount(row.amount),
                                      },
                                  ]
                                : []),
                        ]}
                        rows={preview.charges}
                        rowKey={(row, index) => `${row.label}-${index}`}
                        caption="Additional Charges"
                    />
                </ConfirmationSection>
            ) : null}
        </div>
    );
}

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    previewUrl: string;
    request: TripInvoicePreviewRequest;
    invoiceType: 'individual' | 'consolidated';
    invoiceDate: string;
    particularsLabel: string;
    canViewFreight: boolean;
    processing: boolean;
    errors: Errors;
    onConfirm: () => void;
};

/**
 * OwnFleet trip invoice confirmation (Rules §49, invoice tone): invoice information, the Trip
 * Bilties, additional charges and the server-calculated freight, GST and final amount, reusing
 * the unified FTL summary. Submission errors stay in the dialog; it closes only on success.
 */
export function TripInvoiceConfirmationDialog({
    open,
    onOpenChange,
    previewUrl,
    request,
    invoiceType,
    invoiceDate,
    particularsLabel,
    canViewFreight,
    processing,
    errors,
    onConfirm,
}: Props) {
    const { preview, loading, error } = useTripInvoicePreview(
        previewUrl,
        request,
        open,
    );
    const messages = [...(error ? [error] : []), ...errorMessages(errors)];
    const biltyCount =
        preview?.bilties.length ?? request.lorry_receipt_ids.length;

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone="invoice"
            size="xl"
            title="Confirm Invoice"
            description={`${preview?.customer.name ?? 'Calculating invoice amounts…'} · ${biltyCount} ${biltyCount === 1 ? 'Bilty' : 'Bilties'}`}
            confirmLabel="Confirm & Create Invoice"
            dismissLabel="Back to Edit"
            processing={processing}
            confirmDisabled={preview === null}
            onConfirm={() => onConfirm()}
            error={
                messages.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The invoice"
                        outcome="created"
                        errors={messages}
                    />
                ) : undefined
            }
        >
            {preview ? (
                <TripInvoiceReview
                    preview={preview}
                    invoiceType={invoiceType}
                    invoiceDate={invoiceDate}
                    particularsLabel={particularsLabel}
                    canViewFreight={canViewFreight}
                />
            ) : loading ? (
                <div
                    className="grid gap-3 lg:grid-cols-2"
                    aria-busy="true"
                    aria-label="Calculating invoice amounts"
                >
                    <Skeleton className="h-40 rounded-lg" />
                    <Skeleton className="h-40 rounded-lg" />
                    <Skeleton className="h-32 rounded-lg lg:col-span-2" />
                </div>
            ) : null}
        </ConfirmationDialog>
    );
}
