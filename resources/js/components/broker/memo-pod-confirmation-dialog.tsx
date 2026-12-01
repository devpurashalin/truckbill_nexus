import { CircleCheck, FileText, Info } from 'lucide-react';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
import { ConfirmationDataTable } from '@/components/form-confirmation/confirmation-data-table';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationSummaryCards,
    FinancialValue,
} from '@/components/form-confirmation/confirmation-financials';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationSection,
    ConfirmationStatusChange,
} from '@/components/form-confirmation/confirmation-layout';
import { formatDisplayDate } from '@/lib/dates';

export type MemoPodReviewReceipt = {
    id: string;
    lr_number: string;
    vehicle_registration: string | null;
    freight_rate: string | null;
    bilty_amount: string | null;
    shortage: string | null;
    damage: string | null;
};

export type MemoPodReview = {
    customerName: string | null;
    memoNumber: string;
    memoDate: string;
    podFileName: string | null;
    receipts: MemoPodReviewReceipt[];
    totals: {
        bilty_amount: string | null;
        shortage: string | null;
        damage: string | null;
    };
    /** No-Freight viewers receive no amounts, so the money columns and cards are omitted. */
    showFreight: boolean;
    /** Mark as Delivered → Yes: delivery and assignment happen in one transaction. */
    markDelivered: boolean;
};

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    review: MemoPodReview;
    processing: boolean;
    errors: string[];
    onConfirm: () => void;
};

const BILTY_PAGE_SIZE = 6;

/** Memo / POD assignment (Rules §49): delivery tone when it also marks the Bilties Delivered. */
export function MemoPodConfirmationDialog({
    open,
    onOpenChange,
    review,
    processing,
    errors,
    onConfirm,
}: Props) {
    const count = review.receipts.length;
    const biltyLabel = `${count} ${count === 1 ? 'Bilty' : 'Bilties'}`;
    const memoDate = formatDisplayDate(review.memoDate);

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone={review.markDelivered ? 'delivery' : 'create'}
            size={count > BILTY_PAGE_SIZE ? 'fullscreen' : 'xl'}
            title={
                review.markDelivered
                    ? `Confirm Delivery & Memo / POD — ${biltyLabel}`
                    : `Confirm Memo / POD — ${biltyLabel}`
            }
            description={
                review.markDelivered
                    ? 'The Bilties are marked Delivered on the Memo Date and the Memo / POD is assigned in one step.'
                    : 'Only the Memo / POD is assigned; delivery status does not change.'
            }
            confirmLabel={
                review.markDelivered
                    ? 'Mark Delivered & Assign'
                    : 'Assign Memo / POD'
            }
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The Memo / POD"
                        outcome="assigned"
                        errors={errors}
                    />
                ) : undefined
            }
            onConfirm={() => onConfirm()}
        >
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                <ConfirmationSection
                    title="Memo / POD"
                    icon={FileText}
                    tone="business"
                >
                    <ConfirmationInfoGrid
                        columns={3}
                        items={[
                            {
                                label: 'Memo / POD No.',
                                value: (
                                    <span
                                        className="text-base font-bold"
                                        data-testid="memo-pod-review-number"
                                    >
                                        {review.memoNumber}
                                    </span>
                                ),
                            },
                            { label: 'Memo Date', value: memoDate },
                            { label: 'Bilties', value: biltyLabel },
                            {
                                label: 'Customer',
                                value: review.customerName ?? '—',
                                span: 'full',
                            },
                            {
                                label: 'POD Document',
                                value: review.podFileName ?? 'Not attached',
                                span: 'full',
                            },
                        ]}
                    />
                </ConfirmationSection>
                <DeliveryOutcome
                    markDelivered={review.markDelivered}
                    memoDate={memoDate}
                />
            </div>

            <ConfirmationDataTable
                caption="Selected Bilties"
                testId="memo-pod-review-bilties"
                rows={review.receipts}
                rowKey={(row) => row.id}
                pageSize={BILTY_PAGE_SIZE}
                columns={[
                    {
                        key: 'bilty',
                        header: 'Bilty No.',
                        render: (row) => (
                            <span className="font-medium">{row.lr_number}</span>
                        ),
                    },
                    {
                        key: 'truck',
                        header: 'Truck',
                        render: (row) => row.vehicle_registration ?? '—',
                    },
                    ...(review.showFreight
                        ? [
                              {
                                  key: 'rate',
                                  header: 'Freight Rate',
                                  align: 'right' as const,
                                  render: (row: MemoPodReviewReceipt) => (
                                      <FinancialValue
                                          value={row.freight_rate}
                                          role="rate"
                                          format="rate"
                                      />
                                  ),
                              },
                              {
                                  key: 'amount',
                                  header: 'Bilty Amount',
                                  align: 'right' as const,
                                  render: (row: MemoPodReviewReceipt) => (
                                      <FinancialValue
                                          value={row.bilty_amount}
                                          role="customerFreight"
                                      />
                                  ),
                              },
                              {
                                  key: 'shortage',
                                  header: 'Shortage',
                                  align: 'right' as const,
                                  render: (row: MemoPodReviewReceipt) => (
                                      <FinancialValue
                                          value={row.shortage}
                                          role="deduction"
                                      />
                                  ),
                              },
                              {
                                  key: 'damage',
                                  header: 'Damage',
                                  align: 'right' as const,
                                  render: (row: MemoPodReviewReceipt) => (
                                      <FinancialValue
                                          value={row.damage}
                                          role="deduction"
                                      />
                                  ),
                              },
                          ]
                        : []),
                ]}
            />

            {review.showFreight ? (
                <ConfirmationSummaryCards
                    testId="memo-pod-review-totals"
                    items={[
                        {
                            label: 'Total Bilty Amount',
                            value: review.totals.bilty_amount,
                            role: 'customerFreight',
                        },
                        {
                            label: 'Total Shortage',
                            value: review.totals.shortage,
                            role: 'deduction',
                        },
                        {
                            label: 'Total Damage',
                            value: review.totals.damage,
                            role: 'deduction',
                        },
                    ]}
                />
            ) : null}
        </ConfirmationDialog>
    );
}

function DeliveryOutcome({
    markDelivered,
    memoDate,
}: {
    markDelivered: boolean;
    memoDate: string;
}) {
    return (
        <ConfirmationSection
            title="Delivery Status"
            icon={markDelivered ? CircleCheck : Info}
            tone={markDelivered ? 'success' : 'neutral'}
        >
            {markDelivered ? (
                <div
                    className="space-y-2"
                    data-testid="memo-pod-review-delivery"
                >
                    <ConfirmationStatusChange
                        current={
                            <ConfirmationBadge tone="info">
                                In Progress
                            </ConfirmationBadge>
                        }
                        next={
                            <ConfirmationBadge
                                tone="success"
                                icon={CircleCheck}
                            >
                                Delivered
                            </ConfirmationBadge>
                        }
                        effectiveDate={memoDate}
                    />
                    <p className="text-sm text-muted-foreground">
                        Every selected Bilty becomes Delivered and invoiceable.
                    </p>
                </div>
            ) : (
                <div
                    className="space-y-2"
                    data-testid="memo-pod-review-delivery"
                >
                    <ConfirmationBadge tone="neutral">
                        Delivery status unchanged
                    </ConfirmationBadge>
                    <p className="text-sm text-muted-foreground">
                        The Memo / POD groups these Bilties for invoicing.
                        Delivered Bilties keep their delivery date; the others
                        stay undelivered until Mark as Delivered.
                    </p>
                </div>
            )}
        </ConfirmationSection>
    );
}
