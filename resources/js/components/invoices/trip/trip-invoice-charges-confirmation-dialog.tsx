import type { Errors } from '@inertiajs/core';
import { IndianRupee, ReceiptText } from 'lucide-react';
import { ChangeComparisonTable } from '@/components/form-confirmation/change-comparison-table';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationSummaryCards,
    type ConfirmationSummaryItem,
} from '@/components/form-confirmation/confirmation-financials';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationSection,
} from '@/components/form-confirmation/confirmation-layout';
import type { ChangeReview } from '@/components/form-confirmation/types';
import { errorMessages } from '@/components/form-confirmation/use-confirmation-visit';
import { Skeleton } from '@/components/ui/skeleton';
import { formatAmount, formatPercent } from '@/lib/display-format';
import { parseNumeric } from '@/lib/operational-weight';
import {
    useTripInvoiceChargePreview,
    type TripInvoiceChargeInput,
    type TripInvoiceChargeMoney,
    type TripInvoiceChargePreviewLine,
} from './use-trip-invoice-charge-preview';

function changeRow(
    label: string,
    previous: string,
    next: string,
    group: string,
): ChangeReview[] {
    return previous === next
        ? []
        : [{ label, previous, next, changeType: 'modified', group }];
}

function money(value: string | null): string {
    return formatAmount(value);
}

function hasGst(figure: TripInvoiceChargeMoney): boolean {
    return (parseNumeric(figure.gst_amount) ?? 0) > 0;
}

function lineChanges(
    previous: TripInvoiceChargePreviewLine[],
    next: TripInvoiceChargePreviewLine[],
    canViewFreight: boolean,
): ChangeReview[] {
    const pool = [...previous];
    const changes: ChangeReview[] = [];

    for (const line of next) {
        const index = pool.findIndex(
            (candidate) =>
                candidate.charge_type === line.charge_type &&
                candidate.description.trim() === line.description.trim(),
        );
        if (index === -1) {
            changes.push({
                label: line.label,
                previous: '—',
                next: canViewFreight
                    ? `${line.description} · ${money(line.amount)}`
                    : line.description,
                changeType: 'added',
                group: 'Charges',
            });
            continue;
        }

        const [matched] = pool.splice(index, 1);
        if (canViewFreight && money(matched.amount) !== money(line.amount)) {
            changes.push({
                label: `${line.label} — ${line.description}`,
                previous: money(matched.amount),
                next: money(line.amount),
                changeType: 'modified',
                group: 'Charges',
            });
        }
    }

    for (const line of pool) {
        changes.push({
            label: line.label,
            previous: canViewFreight
                ? `${line.description} · ${money(line.amount)}`
                : line.description,
            next: '—',
            changeType: 'removed',
            group: 'Charges',
        });
    }

    return changes;
}

function financialChanges(
    previous: TripInvoiceChargeMoney,
    revised: TripInvoiceChargeMoney,
): ChangeReview[] {
    const rows: [string, string | null, string | null][] = [
        [
            'Additional Charges',
            previous.additional_charges_total,
            revised.additional_charges_total,
        ],
        ['Taxable Amount', previous.taxable_total, revised.taxable_total],
    ];

    if (hasGst(previous) || hasGst(revised)) {
        rows.push(['GST', previous.gst_amount, revised.gst_amount]);
        if (
            previous.supply_type === 'intra_state' ||
            revised.supply_type === 'intra_state'
        ) {
            rows.push(
                ['CGST', previous.cgst_amount, revised.cgst_amount],
                ['SGST', previous.sgst_amount, revised.sgst_amount],
            );
        }
        if (
            previous.supply_type === 'inter_state' ||
            revised.supply_type === 'inter_state'
        ) {
            rows.push(['IGST', previous.igst_amount, revised.igst_amount]);
        }
    }

    rows.push(['Invoice Total', previous.invoice_total, revised.invoice_total]);

    return rows.flatMap(([label, before, after]) =>
        changeRow(label, money(before), money(after), 'Financial Difference'),
    );
}

function summaryItems(
    revised: TripInvoiceChargeMoney,
): ConfirmationSummaryItem[] {
    const items: ConfirmationSummaryItem[] = [
        {
            label: 'Additional Charges',
            value: revised.additional_charges_total,
            role: 'total',
        },
        { label: 'Taxable Amount', value: revised.taxable_total },
    ];

    if (revised.supply_type === 'intra_state') {
        items.push(
            {
                label: `CGST${rateSuffix(revised.cgst_rate)}`,
                value: revised.cgst_amount,
                role: 'gst',
                hint:
                    revised.tax_liability === 'rcm'
                        ? 'Reverse charge — payable by the customer'
                        : undefined,
            },
            {
                label: `SGST${rateSuffix(revised.sgst_rate)}`,
                value: revised.sgst_amount,
                role: 'gst',
            },
        );
    } else if (revised.supply_type === 'inter_state') {
        items.push({
            label: `IGST${rateSuffix(revised.igst_rate)}`,
            value: revised.igst_amount,
            role: 'gst',
            hint:
                revised.tax_liability === 'rcm'
                    ? 'Reverse charge — payable by the customer'
                    : undefined,
        });
    } else if (hasGst(revised)) {
        items.push({
            label: 'GST',
            value: revised.gst_amount,
            role: 'gst',
        });
    }

    items.push({
        label: 'Invoice Total',
        value: revised.invoice_total,
        role: 'total',
    });

    return items;
}

function rateSuffix(rate: string | null): string {
    return rate !== null && parseNumeric(rate)
        ? ` (${formatPercent(rate)})`
        : '';
}

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    previewUrl: string;
    invoiceNumber: string;
    editRemark: string;
    charges: TripInvoiceChargeInput[];
    previousCharges: TripInvoiceChargePreviewLine[];
    canViewFreight: boolean;
    processing: boolean;
    errors: Errors;
    onConfirm: () => void;
};

/**
 * OwnFleet trip invoice additional-charge confirmation (Rules §49, adjustment tone).
 * Totals and GST come from the server preview. Edit shows only changed charges and figures.
 */
export function TripInvoiceChargesConfirmationDialog({
    open,
    onOpenChange,
    previewUrl,
    invoiceNumber,
    editRemark,
    charges,
    previousCharges,
    canViewFreight,
    processing,
    errors,
    onConfirm,
}: Props) {
    const { preview, loading, error } = useTripInvoiceChargePreview(
        previewUrl,
        charges,
        open,
    );
    const messages = [...(error ? [error] : []), ...errorMessages(errors)];
    const changes =
        preview === null
            ? []
            : [
                  ...lineChanges(
                      previousCharges,
                      preview.charges,
                      canViewFreight,
                  ),
                  ...(canViewFreight
                      ? financialChanges(preview.previous, preview.revised)
                      : []),
              ];

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone="adjustment"
            size="large"
            title="Confirm Additional Charges"
            description={`${invoiceNumber} · additional charges`}
            confirmLabel="Confirm & Update"
            dismissLabel="Back to Edit"
            processing={processing}
            confirmDisabled={preview === null}
            onConfirm={() => onConfirm()}
            error={
                messages.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The additional charges"
                        outcome="updated"
                        errors={messages}
                    />
                ) : undefined
            }
        >
            {preview ? (
                <div
                    className="space-y-3"
                    data-testid="trip-invoice-charges-confirmation"
                >
                    <div className="grid gap-3 lg:grid-cols-2">
                        <ConfirmationSection
                            title="Additional Charges"
                            icon={ReceiptText}
                            tone="financial"
                        >
                            <div className="overflow-x-auto rounded-md border border-border">
                                <table
                                    className="w-full border-collapse text-left text-sm"
                                    data-testid="trip-invoice-charge-lines"
                                >
                                    <caption className="sr-only">
                                        Additional Charges
                                    </caption>
                                    <thead className="bg-muted/50 text-xs text-muted-foreground">
                                        <tr>
                                            <th
                                                scope="col"
                                                className="px-2.5 py-1.5 font-medium"
                                            >
                                                Charge
                                            </th>
                                            <th
                                                scope="col"
                                                className="px-2.5 py-1.5 font-medium"
                                            >
                                                Description
                                            </th>
                                            {canViewFreight ? (
                                                <th
                                                    scope="col"
                                                    className="px-2.5 py-1.5 text-right font-medium"
                                                >
                                                    Amount
                                                </th>
                                            ) : null}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {preview.charges.map((row, index) => (
                                            <tr
                                                key={`${row.charge_type}-${index}`}
                                                className="border-t border-border/60"
                                            >
                                                <td className="px-2.5 py-1.5 align-top">
                                                    {row.label}
                                                </td>
                                                <td className="px-2.5 py-1.5 align-top break-words">
                                                    {row.description}
                                                </td>
                                                {canViewFreight ? (
                                                    <td className="px-2.5 py-1.5 text-right whitespace-nowrap tabular-nums">
                                                        {money(row.amount)}
                                                    </td>
                                                ) : null}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </ConfirmationSection>
                        <ConfirmationSection
                            title="Revised Totals"
                            icon={IndianRupee}
                            tone="financial"
                        >
                            <ConfirmationInfoGrid
                                columns={2}
                                items={[
                                    {
                                        label: 'Invoice No.',
                                        value: invoiceNumber,
                                    },
                                    {
                                        label: 'Edit Remark',
                                        value: editRemark,
                                        span: 'full',
                                    },
                                ]}
                            />
                            {canViewFreight ? (
                                <ConfirmationSummaryCards
                                    testId="trip-invoice-charge-summary"
                                    items={summaryItems(preview.revised)}
                                />
                            ) : null}
                        </ConfirmationSection>
                    </div>
                    <ConfirmationSection title="Changes" tone="warning">
                        {changes.length > 0 ? (
                            <ChangeComparisonTable changes={changes} compact />
                        ) : (
                            <p className="text-sm text-muted-foreground">
                                No changes to the additional charges.
                            </p>
                        )}
                    </ConfirmationSection>
                </div>
            ) : loading ? (
                <div
                    className="grid gap-3 lg:grid-cols-2"
                    aria-busy="true"
                    aria-label="Calculating revised invoice amounts"
                >
                    <Skeleton className="h-36 rounded-lg" />
                    <Skeleton className="h-36 rounded-lg" />
                </div>
            ) : null}
        </ConfirmationDialog>
    );
}
