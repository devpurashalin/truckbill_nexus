import { Layers, Truck } from 'lucide-react';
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
    ConfirmationSection,
} from '@/components/form-confirmation/confirmation-layout';
import type { ChangeReview } from '@/components/form-confirmation/types';
import { formatDisplayDate } from '@/lib/dates';
import { formatQuantity, formatWeightMt } from '@/lib/display-format';

/** Truck, Payee, Driver, Reference and TDS shared by every Linked Bilty. */
export type LinkedBiltySharedReview = {
    biltyDate: string;
    truck: string | null;
    driver: string | null;
    payTo: string | null;
    payee: string | null;
    tdsPercent: string | null;
    referenceBy: string | null;
    remarks: string | null;
};

/** One Linked Bilty; freight is null when the operator cannot view freight. */
export type LinkedBiltyMemberReview = {
    key: string;
    biltyNumber: string;
    customer: string;
    consignor: string;
    consignee: string;
    from: string;
    to: string;
    goods: string;
    units: number;
    actualWeightMt: number;
    chargedWeightMt: number;
    freight: number | null;
};

export type LinkedBiltyReview = {
    mode: 'create' | 'edit';
    groupNumber: string | null;
    shared: LinkedBiltySharedReview;
    members: LinkedBiltyMemberReview[];
    totals: {
        units: number;
        actualWeightMt: number;
        chargedWeightMt: number;
        freight: number | null;
    };
    changes: ChangeReview[];
    editRemark: string;
};

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    review: LinkedBiltyReview;
    processing: boolean;
    errors: string[];
    onConfirm: () => void;
};

const MEMBERS_PAGE_SIZE = 5;

/** Linked Bilty create / edit confirmation (Rules §49): shared transport once, then each Bilty. */
export function LinkedBiltyConfirmationDialog({
    open,
    onOpenChange,
    review,
    processing,
    errors,
    onConfirm,
}: Props) {
    const isEdit = review.mode === 'edit';
    const count = review.members.length;

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone={isEdit ? 'update' : 'create'}
            size={isEdit ? 'large' : 'xl'}
            title={
                isEdit
                    ? `Confirm Linked Bilty Update — ${review.groupNumber ?? ''}`
                    : `Confirm ${count} Linked Bilties`
            }
            description="All Linked Bilties are saved together or not at all. Back to Edit keeps every entered value."
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The Linked Bilties"
                        errors={errors}
                    />
                ) : undefined
            }
            onConfirm={() => onConfirm()}
        >
            <SharedTransportSection shared={review.shared} />
            {isEdit ? (
                review.changes.length > 0 ? (
                    <ChangeComparisonTable changes={review.changes} />
                ) : (
                    <p className="text-sm text-muted-foreground">
                        No field changes detected.
                    </p>
                )
            ) : (
                <ConfirmationSection
                    title={`Linked Bilties (${count})`}
                    icon={Layers}
                    tone="route"
                >
                    <MembersTable
                        members={review.members}
                        showFreight={review.totals.freight !== null}
                    />
                </ConfirmationSection>
            )}
            <ConfirmationSummaryCards
                testId="linked-bilty-summary"
                items={consolidatedSummary(review)}
            />
            {isEdit ? (
                <ConfirmationEditRemark remark={review.editRemark} />
            ) : null}
        </ConfirmationDialog>
    );
}

function SharedTransportSection({
    shared,
}: {
    shared: LinkedBiltySharedReview;
}) {
    return (
        <ConfirmationSection
            title="Shared Transport Details"
            icon={Truck}
            tone="business"
        >
            <ConfirmationInfoGrid
                columns={4}
                items={[
                    {
                        label: 'Bilty Date',
                        value: formatDisplayDate(shared.biltyDate),
                    },
                    { label: 'Truck', value: shared.truck },
                    { label: 'Driver', value: shared.driver },
                    { label: 'Pay To', value: shared.payTo },
                    { label: 'Payee', value: shared.payee },
                    {
                        label: 'Applicable TDS',
                        value: shared.tdsPercent ? (
                            <FinancialValue
                                value={shared.tdsPercent}
                                role="tds"
                                format="percent"
                            />
                        ) : null,
                    },
                    { label: 'Reference By', value: shared.referenceBy },
                    { label: 'Remarks', value: shared.remarks },
                ]}
            />
        </ConfirmationSection>
    );
}

function MembersTable({
    members,
    showFreight,
}: {
    members: LinkedBiltyMemberReview[];
    showFreight: boolean;
}) {
    return (
        <ConfirmationDataTable
            caption="Linked Bilties"
            testId="linked-bilty-members-review"
            rows={members}
            rowKey={(row) => row.key}
            pageSize={MEMBERS_PAGE_SIZE}
            columns={[
                {
                    key: 'bilty',
                    header: 'Bilty No.',
                    render: (row, index) => (
                        <>
                            <span className="font-semibold">
                                {row.biltyNumber}
                            </span>
                            <span className="block text-xs text-muted-foreground">
                                Bilty {index + 1}
                            </span>
                        </>
                    ),
                },
                {
                    key: 'customer',
                    header: 'Customer',
                    render: (row) => (
                        <>
                            <span className="font-medium">{row.customer}</span>
                            <span className="block text-xs text-muted-foreground">
                                {row.consignor} → {row.consignee}
                            </span>
                        </>
                    ),
                },
                {
                    key: 'route',
                    header: 'Route',
                    render: (row) => `${row.from} → ${row.to}`,
                },
                {
                    key: 'goods',
                    header: 'Goods',
                    render: (row) => row.goods,
                },
                {
                    key: 'units',
                    header: 'Units',
                    align: 'right',
                    render: (row) => formatQuantity(row.units),
                },
                {
                    key: 'weight',
                    header: 'Charged Wt.',
                    align: 'right',
                    render: (row) => (
                        <>
                            {formatWeightMt(row.chargedWeightMt)}
                            <span className="block text-xs text-muted-foreground">
                                Actual {formatWeightMt(row.actualWeightMt)}
                            </span>
                        </>
                    ),
                },
                ...(showFreight
                    ? [
                          {
                              key: 'freight',
                              header: 'Freight',
                              align: 'right' as const,
                              render: (row: LinkedBiltyMemberReview) => (
                                  <FinancialValue
                                      value={row.freight}
                                      role="customerFreight"
                                  />
                              ),
                          },
                      ]
                    : []),
            ]}
        />
    );
}

function consolidatedSummary(
    review: LinkedBiltyReview,
): ConfirmationSummaryItem[] {
    const { totals } = review;
    const items: ConfirmationSummaryItem[] = [
        {
            label: 'Linked Bilties',
            value: review.members.length,
            format: 'quantity',
        },
        { label: 'Total Units', value: totals.units, format: 'quantity' },
        {
            label: 'Total Actual Wt.',
            value: totals.actualWeightMt,
            format: 'weightMt',
        },
        {
            label: 'Total Charged Wt.',
            value: totals.chargedWeightMt,
            format: 'weightMt',
        },
    ];
    if (totals.freight !== null) {
        items.push({
            label: 'Total Freight',
            value: totals.freight,
            role: 'customerFreight',
        });
    }

    return items;
}
