import { CircleAlert } from 'lucide-react';
import type { ConfirmationSummaryItem } from '@/components/form-confirmation/confirmation-financials';
import { ConfirmationSummaryCards } from '@/components/form-confirmation/confirmation-financials';
import { Skeleton } from '@/components/ui/skeleton';
import { formatAmount, formatPercent } from '@/lib/display-format';
import { KG_PER_MT, parseNumeric } from '@/lib/operational-weight';
import type { FtlTotals } from './types';

function rateSuffix(rate: string | null): string {
    return rate !== null && parseNumeric(rate)
        ? ` (${formatPercent(rate)})`
        : '';
}

/** GST lines as charged: CGST + SGST intra-state, IGST inter-state, or a single nil GST line. */
export function ftlGstItems(totals: FtlTotals): ConfirmationSummaryItem[] {
    const hint =
        totals.tax_liability === 'rcm'
            ? 'Reverse charge — payable by the customer'
            : undefined;

    if (totals.supply_type === 'intra_state') {
        return [
            {
                label: `CGST${rateSuffix(totals.cgst_rate)}`,
                value: totals.cgst_amount,
                role: 'gst',
                hint,
            },
            {
                label: `SGST${rateSuffix(totals.sgst_rate)}`,
                value: totals.sgst_amount,
                role: 'gst',
                hint,
            },
        ];
    }
    if (totals.supply_type === 'inter_state') {
        return [
            {
                label: `IGST${rateSuffix(totals.igst_rate)}`,
                value: totals.igst_amount,
                role: 'gst',
                hint,
            },
        ];
    }

    return [
        {
            label: 'GST',
            value: totals.gst_amount,
            role: 'gst',
            hint: 'Not charged for this GST registration',
        },
    ];
}

/** Server-calculated invoice summary figures, shared by the form and the confirmation. */
export function ftlSummaryItems(
    totals: FtlTotals,
    canViewFreight: boolean,
): ConfirmationSummaryItem[] {
    const counts: ConfirmationSummaryItem[] = [
        {
            label: 'Total Bilties',
            value: totals.bilty_count,
            format: 'quantity',
        },
        {
            label: 'Charged Weight',
            value: (parseNumeric(totals.charged_weight_kg) ?? 0) / KG_PER_MT,
            format: 'weightMt',
        },
    ];
    if (!canViewFreight) {
        return counts;
    }

    return [
        ...counts,
        {
            label: 'Freight',
            value: totals.freight_total,
            role: 'customerFreight',
        },
        { label: 'Additional Charges', value: totals.charges_total },
        {
            label: 'Deductions',
            value: totals.deduction_total,
            role: 'deduction',
        },
        { label: 'Taxable Amount', value: totals.taxable_total },
        {
            label: 'GST %',
            value: totals.gst_rate_percent,
            format: 'percent',
            role: 'gst',
        },
        ...ftlGstItems(totals),
        { label: 'Round Off', value: totals.round_off },
    ];
}

/** Live summary of the current selection; the server preview is the only source of amounts. */
export function FtlInvoiceSummary({
    totals,
    loading,
    error,
    canViewFreight,
}: {
    totals: FtlTotals | null;
    loading: boolean;
    error: string | null;
    canViewFreight: boolean;
}) {
    if (error) {
        return (
            <p
                role="alert"
                className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm"
            >
                <CircleAlert
                    className="size-4 shrink-0 text-destructive"
                    aria-hidden
                />
                {error}
            </p>
        );
    }
    if (totals === null) {
        return loading ? (
            <div
                className="grid grid-cols-2 gap-2 sm:grid-cols-6"
                aria-busy="true"
                aria-label="Calculating invoice amounts"
            >
                {Array.from({ length: 6 }, (_, index) => (
                    <Skeleton key={index} className="h-14 rounded-lg" />
                ))}
            </div>
        ) : null;
    }

    return (
        <div
            className="space-y-2"
            aria-busy={loading || undefined}
            data-testid="ftl-invoice-summary"
        >
            <ConfirmationSummaryCards
                items={ftlSummaryItems(totals, canViewFreight)}
                testId="ftl-summary-cards"
            />
            {canViewFreight ? (
                <div
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-[#2D8CFF] bg-[#2D8CFF]/5 px-4 py-3"
                    data-testid="ftl-final-amount"
                >
                    <span className="text-sm font-semibold tracking-wide uppercase">
                        Final Invoice Amount
                    </span>
                    <span className="text-2xl font-bold text-[#1F6FD1] tabular-nums">
                        {formatAmount(totals.invoice_total)}
                    </span>
                </div>
            ) : (
                <p className="text-sm text-muted-foreground">
                    Freight and invoice amounts are hidden for your role.
                </p>
            )}
        </div>
    );
}
