import { FileText, ReceiptText } from 'lucide-react';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationSummaryCards,
    FinancialValue,
} from '@/components/form-confirmation/confirmation-financials';
import type { ConfirmationSummaryItem } from '@/components/form-confirmation/confirmation-financials';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationNotice,
    ConfirmationSection,
} from '@/components/form-confirmation/confirmation-layout';
import type { ConfirmationInfoItem } from '@/components/form-confirmation/confirmation-layout';
import {
    errorMessages,
    useConfirmationVisit,
} from '@/components/form-confirmation/use-confirmation-visit';
import { formatPercent } from '@/lib/display-format';

export type SubscriptionInvoiceTotals = {
    taxable_amount: string;
    gst_rate_percent: string;
    cgst_amount: string;
    sgst_amount: string;
    igst_amount: string;
    amount: string;
};

function taxSummary(
    totals: SubscriptionInvoiceTotals,
): ConfirmationSummaryItem[] {
    const rate = formatPercent(totals.gst_rate_percent);
    const gst: ConfirmationSummaryItem[] =
        Number(totals.igst_amount) > 0
            ? [
                  {
                      label: `IGST (${rate})`,
                      value: totals.igst_amount,
                      role: 'gst',
                  },
              ]
            : [
                  { label: 'CGST', value: totals.cgst_amount, role: 'gst' },
                  { label: 'SGST', value: totals.sgst_amount, role: 'gst' },
              ];

    return [
        { label: 'Taxable Amount', value: totals.taxable_amount },
        ...gst,
        { label: 'Total Amount', value: totals.amount, role: 'total' },
    ];
}

/** Internal approval that permanently issues a subscription tax invoice to the Customer. */
export function SubscriptionInvoiceApprovalDialog({
    open,
    onOpenChange,
    invoice,
    totals,
    processing,
    errors,
    onConfirm,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    invoice: ConfirmationInfoItem[];
    totals: SubscriptionInvoiceTotals;
    processing: boolean;
    errors: string[];
    onConfirm: () => void;
}) {
    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone="invoice"
            size="large"
            title="Confirm Subscription Invoice Approval"
            description="Review the invoice before issuing it to the Customer."
            confirmLabel="Confirm & Approve Invoice"
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The invoice"
                        errors={errors}
                        outcome="approved"
                    />
                ) : undefined
            }
            onConfirm={onConfirm}
        >
            <ConfirmationSection
                title="Invoice"
                icon={FileText}
                tone="business"
            >
                <ConfirmationInfoGrid columns={3} items={invoice} />
            </ConfirmationSection>
            <ConfirmationSection
                title="Amounts"
                icon={ReceiptText}
                tone="financial"
            >
                <ConfirmationSummaryCards items={taxSummary(totals)} />
            </ConfirmationSection>
            <ConfirmationNotice
                tone="warning"
                title="What happens next"
                items={[
                    'The Billing Profile, Invoice Number, Invoice Date and Customer snapshot are locked permanently.',
                    'The invoice becomes available to the Customer and is emailed to them.',
                    'Later corrections require a Credit Note; the payment amount and entitlements stay unchanged.',
                ]}
                testId="confirmation-consequences"
            />
        </ConfirmationDialog>
    );
}

/** Credit Note issue against an approved subscription invoice; the original stays immutable. */
export function SubscriptionCreditNoteDialog({
    open,
    onOpenChange,
    url,
    invoice,
    invoiceTotal,
    creditAmount,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    url: string;
    invoice: ConfirmationInfoItem[];
    invoiceTotal: string;
    creditAmount: string;
}) {
    const visit = useConfirmationVisit();
    const otherErrors = errorMessages(visit.errors, ['reason']);
    const isFullCredit = creditAmount.trim() === '';

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={(next) => {
                visit.clearErrors();
                onOpenChange(next);
            }}
            tone="adjustment"
            size="medium"
            title="Issue Credit Note"
            description="A Credit Note corrects an approved invoice without altering it."
            confirmLabel="Confirm Credit Note"
            processing={visit.processing}
            error={
                otherErrors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The Credit Note"
                        errors={otherErrors}
                        outcome="issued"
                    />
                ) : undefined
            }
            reason={{
                label: 'Credit Note Reason',
                placeholder: 'Refund or billing adjustment reason',
                error: visit.errors.reason,
            }}
            onConfirm={(reason) =>
                visit.submit(
                    'post',
                    url,
                    {
                        reason: reason ?? '',
                        ...(isFullCredit ? {} : { amount: creditAmount }),
                    },
                    { onSuccess: () => onOpenChange(false) },
                )
            }
        >
            <ConfirmationSection
                title="Original invoice"
                icon={FileText}
                tone="business"
            >
                <ConfirmationInfoGrid
                    columns={3}
                    items={[
                        ...invoice,
                        {
                            label: 'Invoice Total',
                            value: (
                                <FinancialValue
                                    value={invoiceTotal}
                                    role="total"
                                />
                            ),
                        },
                        {
                            label: 'Credit Amount',
                            value: (
                                <FinancialValue
                                    value={
                                        isFullCredit
                                            ? invoiceTotal
                                            : creditAmount
                                    }
                                    role="deduction"
                                />
                            ),
                        },
                    ]}
                />
            </ConfirmationSection>
            <ConfirmationNotice
                tone="warning"
                title="What happens next"
                items={[
                    isFullCredit
                        ? 'The full invoice amount is credited.'
                        : 'Only the entered amount is credited.',
                    'A separate Credit Note document is issued; the original invoice stays unchanged.',
                ]}
                testId="confirmation-consequences"
            />
        </ConfirmationDialog>
    );
}
