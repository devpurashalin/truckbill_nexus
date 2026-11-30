import { FileText } from 'lucide-react';
import { ConfirmationDataTable } from '@/components/form-confirmation/confirmation-data-table';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationSummaryCards,
    FinancialValue,
} from '@/components/form-confirmation/confirmation-financials';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationNotice,
    ConfirmationSection,
} from '@/components/form-confirmation/confirmation-layout';
import { parseNumeric } from '@/lib/operational-weight';

export type LorryHireCancelReview = {
    hireNumber: string;
    biltyNumber: string | null;
    truck: string | null;
    transporter: string | null;
    netPayable: string;
    paidVoucherAmount: string;
    pendingVoucherAmount: string;
    unpaidBalance: string;
    eligibleSettlement: string;
    /** Server description of the selected book settlement choice. */
    settlementOutcome: string;
    vouchers: Array<{
        id: string;
        number: string;
        status: string;
        amount: string;
    }>;
    reason: string;
};

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    review: LorryHireCancelReview;
    processing: boolean;
    errors: string[];
    onConfirm: () => void;
};

/** Lorry Hire cancellation (Rules §49): identification, payment and book balance impact. */
export function LorryHireCancelDialog({
    open,
    onOpenChange,
    review,
    processing,
    errors,
    onConfirm,
}: Props) {
    const hasSettlement = (parseNumeric(review.eligibleSettlement) ?? 0) > 0;

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone="cancel"
            size="large"
            title={`Cancel Lorry Hire ${review.hireNumber}?`}
            description="Review the payment and book balance impact. Cancellation cannot be undone."
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The Lorry Hire"
                        errors={errors}
                    />
                ) : undefined
            }
            onConfirm={() => onConfirm()}
        >
            <ConfirmationSection
                title="Lorry Hire"
                icon={FileText}
                tone="destructive"
            >
                <ConfirmationInfoGrid
                    columns={4}
                    items={[
                        { label: 'Lorry Hire No.', value: review.hireNumber },
                        { label: 'Bilty No.', value: review.biltyNumber },
                        { label: 'Truck', value: review.truck },
                        { label: 'Transporter', value: review.transporter },
                        {
                            label: 'Cancellation Reason',
                            value: review.reason,
                            span: 'full',
                        },
                    ]}
                />
            </ConfirmationSection>
            <ConfirmationSummaryCards
                testId="lorry-hire-cancel-summary"
                items={[
                    {
                        label: 'Net Payable',
                        value: review.netPayable,
                        role: 'netPayable',
                    },
                    {
                        label: 'Paid Vouchers',
                        value: review.paidVoucherAmount,
                        role: 'payment',
                    },
                    {
                        label: 'Pending / In Progress',
                        value: review.pendingVoucherAmount,
                        role: 'outstanding',
                    },
                    {
                        label: 'Unpaid Balance',
                        value: review.unpaidBalance,
                        role: 'outstanding',
                    },
                    {
                        label: 'Book Balance Settlement',
                        value: hasSettlement ? review.eligibleSettlement : 0,
                        role: 'bookBalance',
                    },
                ]}
            />
            {review.vouchers.length > 0 ? (
                <ConfirmationDataTable
                    caption="Vouchers on this Lorry Hire"
                    testId="lorry-hire-cancel-vouchers"
                    rows={review.vouchers}
                    rowKey={(row) => row.id}
                    pageSize={5}
                    columns={[
                        {
                            key: 'number',
                            header: 'Voucher No.',
                            render: (row) => row.number,
                        },
                        {
                            key: 'status',
                            header: 'Status',
                            render: (row) => row.status,
                        },
                        {
                            key: 'amount',
                            header: 'Amount',
                            align: 'right',
                            render: (row) => (
                                <FinancialValue
                                    value={row.amount}
                                    role="payment"
                                />
                            ),
                        },
                    ]}
                />
            ) : null}
            <ConfirmationNotice
                tone="danger"
                title="What happens on cancellation"
                testId="lorry-hire-cancel-consequences"
                items={[
                    'The Lorry Hire status changes to Cancelled. This cannot be undone.',
                    review.settlementOutcome,
                ].filter((item) => item.trim() !== '')}
            />
        </ConfirmationDialog>
    );
}
