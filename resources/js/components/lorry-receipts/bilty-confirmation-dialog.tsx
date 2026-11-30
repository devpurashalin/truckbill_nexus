import { FileText, MapPin, Package, Route, Truck } from 'lucide-react';
import { ChangeComparisonTable } from '@/components/form-confirmation/change-comparison-table';
import {
    DeclarationBadge,
    PanStatusBadge,
    ConfirmationBadge,
} from '@/components/form-confirmation/confirmation-badges';
import { ConfirmationDataTable } from '@/components/form-confirmation/confirmation-data-table';
import {
    ConfirmationDialog,
    type ConfirmationSecondaryAction,
} from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationSummaryCards,
    FinancialValue,
    type ConfirmationSummaryItem,
} from '@/components/form-confirmation/confirmation-financials';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationRoute,
    ConfirmationSection,
    type ConfirmationInfoItem,
} from '@/components/form-confirmation/confirmation-layout';
import type { ChangeReview } from '@/components/form-confirmation/types';
import type { PanStatusValue } from '@/components/lorry-receipts/use-payee-tds-preview';
import { formatDisplayDate } from '@/lib/dates';
import {
    formatAmount,
    formatQuantity,
    formatWeightMt,
} from '@/lib/display-format';

export type BiltyWorkflow = 'broker' | 'own_fleet';

/** One goods line; numbers are raw values formatted here. Freight values are null when hidden. */
export type BiltyGoodsReview = {
    goodsType: string;
    description: string;
    units: string;
    actualWeightMt: string;
    chargedWeightMt: string;
    rateType: string;
    rate: string | null;
    freight: string | number | null;
};

export type BiltyPayeeReview = {
    truckOwner: string;
    payTo: string;
    payee: string;
};

/** Live payee TDS preview; it can resolve after the dialog opens, so it is not snapshotted. */
export type BiltyPayeeCompliance = {
    tdsPercent: string | null;
    declarationReceived: boolean | null;
    panStatus: PanStatusValue | null;
};

/** Planned values only: OwnFleet planning never posts to accounts. Amounts are null when hidden. */
export type BiltyTripPlanningReview = {
    tripType: string;
    assignedDriver: string;
    substituteDriver: string | null;
    startAt: string;
    startingOdometerKm: string;
    expectedDistanceKm: string;
    fuelLitres: string;
    dieselBudget: string | null;
    driverAdvance: string | null;
};

export type BiltyCreateReview = {
    mode: 'create';
    workflow: BiltyWorkflow;
    biltyNumber: string;
    biltyDate: string;
    customer: string;
    referenceBy: string;
    vehicle: string;
    driver: string;
    consignor: string;
    consignee: string;
    from: string;
    to: string;
    goods: BiltyGoodsReview[];
    totals: {
        actualWeightMt: string;
        chargedWeightMt: string;
        units: string;
        freight: string | null;
        additional: string | null;
        total: string | null;
    };
    additional: { label: string; value: string }[];
    /** Broker only. */
    payee: BiltyPayeeReview | null;
    /** OwnFleet only. */
    tripPlanning: BiltyTripPlanningReview | null;
};

export type BiltyEditReview = {
    mode: 'edit';
    workflow: BiltyWorkflow;
    biltyNumber: string;
    biltyDate: string;
    customer: string;
    vehicle: string;
    changes: ChangeReview[];
};

export type BiltyConfirmationReview = BiltyCreateReview | BiltyEditReview;

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    review: BiltyConfirmationReview | null;
    payeeCompliance: BiltyPayeeCompliance | null;
    processing: boolean;
    /** Server validation messages from the last rejected submit. */
    errors: string[];
    onConfirm: () => void;
    secondaryAction?: ConfirmationSecondaryAction;
};

const WORKFLOW_LABEL: Record<BiltyWorkflow, string> = {
    broker: 'Broker',
    own_fleet: 'OwnFleet',
};

const GOODS_PAGE_SIZE = 8;

/** Broker / OwnFleet Bilty create and edit confirmation (Rules §49 reference layout). */
export function BiltyConfirmationDialog({
    open,
    onOpenChange,
    review,
    payeeCompliance,
    processing,
    errors,
    onConfirm,
    secondaryAction,
}: Props) {
    if (review === null) {
        return null;
    }
    const workflowLabel = WORKFLOW_LABEL[review.workflow];
    const isEdit = review.mode === 'edit';

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone={isEdit ? 'update' : 'create'}
            size={isEdit ? 'large' : 'xl'}
            title={
                isEdit
                    ? `Confirm ${workflowLabel} Bilty Update`
                    : `Confirm ${workflowLabel} Bilty`
            }
            description={
                isEdit
                    ? 'Review the changed fields before updating this Bilty.'
                    : 'Review the Bilty before saving. Back to Edit keeps every entered value.'
            }
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The Bilty"
                        errors={errors}
                    />
                ) : undefined
            }
            onConfirm={onConfirm}
            secondaryAction={secondaryAction}
        >
            {review.mode === 'edit' ? (
                <BiltyEditContent review={review} />
            ) : (
                <BiltyCreateContent
                    review={review}
                    payeeCompliance={payeeCompliance}
                />
            )}
        </ConfirmationDialog>
    );
}

function WorkflowBadge({ workflow }: { workflow: BiltyWorkflow }) {
    return (
        <ConfirmationBadge
            tone={workflow === 'broker' ? 'info' : 'success'}
            testId="bilty-workflow"
        >
            {workflow === 'broker' ? 'Market Vehicle' : 'Own Vehicle'}
        </ConfirmationBadge>
    );
}

function BiltyEditContent({ review }: { review: BiltyEditReview }) {
    return (
        <>
            <ConfirmationSection
                title="Bilty"
                icon={FileText}
                tone="business"
                aside={<WorkflowBadge workflow={review.workflow} />}
            >
                <ConfirmationInfoGrid
                    columns={4}
                    items={[
                        { label: 'Bilty No.', value: review.biltyNumber },
                        {
                            label: 'Bilty Date',
                            value: formatDisplayDate(review.biltyDate),
                        },
                        { label: 'Vehicle Number', value: review.vehicle },
                        { label: 'Customer', value: review.customer },
                    ]}
                />
            </ConfirmationSection>
            {review.changes.length > 0 ? (
                <ChangeComparisonTable changes={review.changes} />
            ) : (
                <p className="text-sm text-muted-foreground">
                    No field changes detected.
                </p>
            )}
        </>
    );
}

function BiltyCreateContent({
    review,
    payeeCompliance,
}: {
    review: BiltyCreateReview;
    payeeCompliance: BiltyPayeeCompliance | null;
}) {
    const isBroker = review.workflow === 'broker';

    return (
        <>
            <div className="grid gap-3 lg:grid-cols-3">
                <ConfirmationSection
                    title="Bilty"
                    icon={FileText}
                    tone="business"
                    aside={<WorkflowBadge workflow={review.workflow} />}
                >
                    <ConfirmationInfoGrid
                        items={[
                            { label: 'Bilty No.', value: review.biltyNumber },
                            {
                                label: 'Bilty Date',
                                value: formatDisplayDate(review.biltyDate),
                            },
                            {
                                label: 'Customer',
                                value: review.customer,
                                span: 'full',
                            },
                            {
                                label: 'Reference By',
                                value: review.referenceBy || null,
                                span: 'full',
                            },
                        ]}
                    />
                </ConfirmationSection>
                <ConfirmationSection
                    title={isBroker ? 'Vehicle & Payee' : 'Vehicle & Driver'}
                    icon={Truck}
                >
                    <ConfirmationInfoGrid
                        items={
                            isBroker
                                ? brokerVehicleItems(review, payeeCompliance)
                                : ownFleetVehicleItems(review)
                        }
                    />
                </ConfirmationSection>
                <ConfirmationSection
                    title="Parties & Route"
                    icon={MapPin}
                    tone="route"
                >
                    <ConfirmationInfoGrid
                        items={[
                            { label: 'Consignor', value: review.consignor },
                            { label: 'Consignee', value: review.consignee },
                        ]}
                    />
                    <ConfirmationRoute
                        from={review.from}
                        to={review.to}
                        fromLabel="Loading Station"
                        toLabel="Unloading Station"
                    />
                </ConfirmationSection>
            </div>

            <ConfirmationSection title="Goods & Freight" icon={Package}>
                <BiltyGoodsTable
                    goods={review.goods}
                    showFreight={review.totals.freight !== null}
                />
                <ConfirmationSummaryCards items={goodsSummary(review)} />
            </ConfirmationSection>

            {review.tripPlanning ? (
                <TripPlanningSection planning={review.tripPlanning} />
            ) : null}

            {review.additional.length > 0 ? (
                <ConfirmationSection title="Additional Details">
                    <ConfirmationInfoGrid
                        columns={4}
                        items={review.additional}
                    />
                </ConfirmationSection>
            ) : null}
        </>
    );
}

function brokerVehicleItems(
    review: BiltyCreateReview,
    compliance: BiltyPayeeCompliance | null,
): ConfirmationInfoItem[] {
    const payee = review.payee;

    return [
        { label: 'Vehicle Number', value: review.vehicle },
        { label: 'Driver', value: review.driver },
        { label: 'Truck Owner', value: payee?.truckOwner ?? null },
        { label: 'Pay To', value: payee?.payTo ?? null },
        { label: 'Payee', value: payee?.payee ?? null, span: 'full' },
        {
            label: 'Applicable TDS',
            value: compliance?.tdsPercent ? (
                <FinancialValue
                    value={compliance.tdsPercent}
                    role="tds"
                    format="percent"
                />
            ) : null,
        },
        {
            label: 'PAN Status',
            value: compliance?.panStatus ? (
                <PanStatusBadge status={compliance.panStatus} />
            ) : null,
        },
        {
            label: 'TDS Declaration',
            value:
                compliance && compliance.declarationReceived !== null ? (
                    <DeclarationBadge
                        received={compliance.declarationReceived}
                    />
                ) : null,
            span: 'full',
        },
    ];
}

function ownFleetVehicleItems(
    review: BiltyCreateReview,
): ConfirmationInfoItem[] {
    return [
        { label: 'Vehicle Number', value: review.vehicle },
        {
            label: 'Assigned Driver',
            value: review.tripPlanning?.assignedDriver ?? review.driver,
        },
        {
            label: 'Substitute Driver',
            value: review.tripPlanning?.substituteDriver ?? null,
        },
    ];
}

function BiltyGoodsTable({
    goods,
    showFreight,
}: {
    goods: BiltyGoodsReview[];
    showFreight: boolean;
}) {
    return (
        <ConfirmationDataTable
            caption="Goods"
            testId="bilty-goods-review"
            rows={goods}
            rowKey={(_row, index) => String(index)}
            pageSize={GOODS_PAGE_SIZE}
            columns={[
                {
                    key: 'goods',
                    header: 'Goods',
                    render: (row) => (
                        <>
                            <span className="font-medium">{row.goodsType}</span>
                            {row.description ? (
                                <span className="block text-xs text-muted-foreground">
                                    {row.description}
                                </span>
                            ) : null}
                        </>
                    ),
                },
                {
                    key: 'units',
                    header: 'Units',
                    align: 'right',
                    render: (row) => formatQuantity(row.units),
                },
                {
                    key: 'actual',
                    header: 'Actual Wt.',
                    align: 'right',
                    render: (row) => formatWeightMt(row.actualWeightMt),
                },
                {
                    key: 'charged',
                    header: 'Charged Wt.',
                    align: 'right',
                    render: (row) => formatWeightMt(row.chargedWeightMt),
                },
                {
                    key: 'rateType',
                    header: 'Rate Type',
                    render: (row) => row.rateType,
                },
                ...(showFreight
                    ? [
                          {
                              key: 'rate',
                              header: 'Rate',
                              align: 'right' as const,
                              render: (row: BiltyGoodsReview) => (
                                  <FinancialValue
                                      value={row.rate}
                                      role="rate"
                                      format="rate"
                                  />
                              ),
                          },
                          {
                              key: 'freight',
                              header: 'Customer Freight',
                              align: 'right' as const,
                              render: (row: BiltyGoodsReview) => (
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

function goodsSummary(review: BiltyCreateReview): ConfirmationSummaryItem[] {
    const { totals } = review;
    const items: ConfirmationSummaryItem[] = [
        {
            label: 'Actual Weight',
            value: totals.actualWeightMt,
            format: 'weightMt',
        },
        {
            label: 'Charged Weight',
            value: totals.chargedWeightMt,
            format: 'weightMt',
        },
        { label: 'Units', value: totals.units, format: 'quantity' },
    ];
    if (totals.freight !== null) {
        items.push(
            {
                label: 'Customer Freight',
                value: totals.freight,
                role: 'customerFreight',
            },
            { label: 'Additional Charges', value: totals.additional },
            { label: 'Total Amount', value: totals.total, role: 'total' },
        );
    }

    return items;
}

function TripPlanningSection({
    planning,
}: {
    planning: BiltyTripPlanningReview;
}) {
    const km = (value: string) =>
        value.trim() === '' ? null : `${formatQuantity(value)} KM`;

    return (
        <ConfirmationSection
            title="Trip Planning"
            icon={Route}
            tone="warning"
            aside={
                <ConfirmationBadge tone="warning" testId="planned-badge">
                    Planned — not posted to accounts
                </ConfirmationBadge>
            }
        >
            <ConfirmationInfoGrid
                columns={4}
                items={[
                    { label: 'Trip Type', value: planning.tripType },
                    { label: 'Start Date & Time', value: planning.startAt },
                    {
                        label: 'Planned Starting Odometer',
                        value: km(planning.startingOdometerKm),
                    },
                    {
                        label: 'Planned Distance',
                        value: km(planning.expectedDistanceKm),
                    },
                    {
                        label: 'Planned Fuel Qty',
                        value:
                            planning.fuelLitres.trim() === ''
                                ? null
                                : `${formatQuantity(planning.fuelLitres)} LTR`,
                    },
                    {
                        label: 'Planned Diesel Budget',
                        value: planning.dieselBudget
                            ? formatAmount(planning.dieselBudget)
                            : null,
                    },
                    {
                        label: 'Planned Driver Advance',
                        value: planning.driverAdvance
                            ? formatAmount(planning.driverAdvance)
                            : null,
                    },
                ]}
            />
        </ConfirmationSection>
    );
}
