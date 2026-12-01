import { FileText, MapPin, Package, Route, Truck } from 'lucide-react';
import { ChangeComparisonTable } from '@/components/form-confirmation/change-comparison-table';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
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
} from '@/components/form-confirmation/confirmation-layout';
import type { ChangeReview } from '@/components/form-confirmation/types';
import type { BiltyGoodsReview } from '@/components/lorry-receipts/bilty-confirmation-dialog';
import { formatDisplayDate } from '@/lib/dates';
import {
    formatAmount,
    formatQuantity,
    formatWeightMt,
} from '@/lib/display-format';
import { freightRateTypeLabel } from '@/lib/freight-rate-type-options';
import type {
    MultiPointGeneratedBiltyPreview,
    TripType,
} from '@/lib/ownfleet-trip';

export type OwnFleetRoundTripLegReview = {
    seq: number;
    fromStation: string;
    toStation: string;
    consignor: string;
    consignee: string;
    /** Billing Customer of the Bilty this leg is billed on ('—' for empty legs). */
    billingCustomer: string;
    isReturnLeg: boolean;
    isEmptyLeg: boolean;
    goodsLabel: string;
    actualWeightMt: string;
    chargedWeightMt: string;
    rateType: string;
    rate: string | null;
    freight: number | null;
    distanceKm: string;
};

export type OwnFleetPlanningConfirmReview = {
    tripType: TripType;
    tripTypeLabel: string;
    assignedDriver: string;
    substituteDriver: string | null;
    startAt: string;
    expectedEndAt: string;
    startingOdometerKm: string;
    expectedDistanceKm: string;
    fuelLitres: string;
    mileageKmPerLtr: string;
    dieselBudget: string | null;
    driverAdvance: string | null;
    notes: string;
};

export type OwnFleetCreateReview = {
    mode: 'create';
    tripType: TripType;
    biltyNumber: string;
    biltyDate: string;
    customer: string;
    vehicle: string;
    vehicleCapacityMt: string;
    driver: string;
    from: string;
    to: string;
    consignor: string;
    consignee: string;
    goods: BiltyGoodsReview[];
    roundTripLegs: OwnFleetRoundTripLegReview[];
    roundTripClosedLoop: boolean;
    multiPointPickupsSummary: Array<{
        code: string;
        station: string;
        weightMt: string;
        pickupDate: string;
    }>;
    multiPointDropsSummary: Array<{
        code: string;
        station: string;
        weightMt: string;
    }>;
    generatedBilties: MultiPointGeneratedBiltyPreview[];
    totals: {
        actualWeightMt: string;
        chargedWeightMt: string;
        units: string;
        freight: string | null;
        additional: string | null;
        total: string | null;
    };
    planning: OwnFleetPlanningConfirmReview;
    additional: { label: string; value: string }[];
};

export type OwnFleetEditReview = {
    mode: 'edit';
    tripType: TripType;
    tripTypeLabel: string;
    biltyNumber: string;
    biltyDate: string;
    customer: string;
    vehicle: string;
    driver: string;
    routeLabel: string;
    generatedBiltiesCount: number;
    roundTripLegsCount: number;
    totals: {
        actualWeightMt: string;
        chargedWeightMt: string;
        freight: string | null;
        dieselBudget: string | null;
        driverAdvance: string | null;
    };
    changes: ChangeReview[];
};

export type OwnFleetConfirmationReview =
    | OwnFleetCreateReview
    | OwnFleetEditReview;

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    review: OwnFleetConfirmationReview | null;
    processing: boolean;
    errors: string[];
    onConfirm: () => void;
    secondaryAction?: ConfirmationSecondaryAction;
};

const COMPACT_TABLE_PAGE_SIZE = 5;

export function OwnFleetConfirmationDialog({
    open,
    onOpenChange,
    review,
    processing,
    errors,
    onConfirm,
    secondaryAction,
}: Props) {
    if (!review) {
        return null;
    }

    const isEdit = review.mode === 'edit';
    const tripLabel =
        review.mode === 'create'
            ? review.planning.tripTypeLabel
            : review.tripTypeLabel;

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone={isEdit ? 'update' : 'create'}
            size="xl"
            title={
                isEdit
                    ? `Confirm OwnFleet ${tripLabel} Update`
                    : `Confirm OwnFleet ${tripLabel} Bilty`
            }
            description={
                isEdit
                    ? 'Compare previous vs revised fields before updating the Bilty and Trip.'
                    : 'Review route, cargo, and planned estimates before creating the Bilty and Trip.'
            }
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The OwnFleet Bilty"
                        errors={errors}
                    />
                ) : undefined
            }
            onConfirm={onConfirm}
            secondaryAction={secondaryAction}
        >
            {review.mode === 'edit' ? (
                <OwnFleetEditContent review={review} />
            ) : review.tripType === 'round_trip' ? (
                <OwnFleetRoundTripCreateContent review={review} />
            ) : review.tripType === 'multi_point' ? (
                <OwnFleetMultiPointCreateContent review={review} />
            ) : (
                <OwnFleetOneWayCreateContent review={review} />
            )}
        </ConfirmationDialog>
    );
}

function TripTypeBadges({
    tripTypeLabel,
    extra,
}: {
    tripTypeLabel: string;
    extra?: string | null;
}) {
    return (
        <div className="flex flex-wrap items-center gap-1.5">
            <ConfirmationBadge tone="success" testId="ownfleet-confirm-badge">
                Own Vehicle
            </ConfirmationBadge>
            <ConfirmationBadge tone="info" testId="ownfleet-confirm-trip-type">
                {tripTypeLabel}
            </ConfirmationBadge>
            {extra ? (
                <ConfirmationBadge tone="neutral">{extra}</ConfirmationBadge>
            ) : null}
        </div>
    );
}

function CompactHeaderGrid({ review }: { review: OwnFleetCreateReview }) {
    return (
        <div className="grid gap-2.5 lg:grid-cols-3">
            <ConfirmationSection
                title="Bilty & Customer"
                icon={FileText}
                tone="business"
                aside={
                    <TripTypeBadges
                        tripTypeLabel={review.planning.tripTypeLabel}
                    />
                }
            >
                <ConfirmationInfoGrid
                    columns={2}
                    items={[
                        { label: 'Bilty No.', value: review.biltyNumber },
                        {
                            label: 'Bilty Date',
                            value: formatDisplayDate(review.biltyDate),
                        },
                        {
                            label: 'Billing Customer',
                            value: review.customer,
                            span: 'full',
                        },
                    ]}
                />
            </ConfirmationSection>

            <ConfirmationSection title="Vehicle & Driver" icon={Truck}>
                <ConfirmationInfoGrid
                    columns={2}
                    items={[
                        { label: 'Truck', value: review.vehicle },
                        {
                            label: 'Capacity',
                            value: review.vehicleCapacityMt
                                ? `${review.vehicleCapacityMt} MT`
                                : null,
                        },
                        {
                            label: 'Assigned Driver',
                            value: review.planning.assignedDriver,
                        },
                        {
                            label: 'Substitute Driver',
                            value: review.planning.substituteDriver,
                        },
                    ]}
                />
            </ConfirmationSection>

            <ConfirmationSection
                title="Trip Planning"
                icon={Route}
                tone="warning"
                aside={
                    <ConfirmationBadge tone="warning" testId="planned-badge">
                        Planned — not posted
                    </ConfirmationBadge>
                }
            >
                <ConfirmationInfoGrid
                    columns={2}
                    items={[
                        {
                            label: 'Trip Start Date',
                            value: formatDisplayDate(review.biltyDate) || '—',
                        },
                        {
                            label: 'Expected End Date',
                            value: review.planning.expectedEndAt || '—',
                        },
                        {
                            label: 'Starting Odometer',
                            value: review.planning.startingOdometerKm
                                ? `${formatQuantity(review.planning.startingOdometerKm)} KM`
                                : '—',
                        },
                        {
                            label: 'Distance / Fuel',
                            value: `${
                                review.planning.expectedDistanceKm
                                    ? `${formatQuantity(review.planning.expectedDistanceKm)} KM`
                                    : '—'
                            } · ${
                                review.planning.fuelLitres
                                    ? `${formatQuantity(review.planning.fuelLitres)} LTR`
                                    : '—'
                            }`,
                        },
                        {
                            label: 'Mileage',
                            value: review.planning.mileageKmPerLtr
                                ? `${review.planning.mileageKmPerLtr} KM/LTR`
                                : null,
                        },
                    ]}
                />
            </ConfirmationSection>
        </div>
    );
}

function compactSummaryItems(
    review: OwnFleetCreateReview,
): ConfirmationSummaryItem[] {
    const items: ConfirmationSummaryItem[] = [
        {
            label: 'Actual Weight',
            value: review.totals.actualWeightMt,
            format: 'weightMt',
        },
        {
            label: 'Charged Weight',
            value: review.totals.chargedWeightMt,
            format: 'weightMt',
        },
    ];

    if (review.totals.freight !== null) {
        items.push(
            {
                label: 'Customer Freight',
                value: review.totals.freight,
                role: 'customerFreight',
            },
            {
                label: 'Planned Diesel Budget',
                value: review.planning.dieselBudget ?? '0',
                hint: 'Estimate — not posted',
            },
            {
                label: 'Planned Driver Advance',
                value: review.planning.driverAdvance ?? '0',
                hint: 'Planning figure',
            },
            {
                label: 'Total Customer Amount',
                value: review.totals.total,
                role: 'total',
            },
        );
    }

    return items;
}

function OwnFleetOneWayCreateContent({
    review,
}: {
    review: OwnFleetCreateReview;
}) {
    const showFreight = review.totals.freight !== null;
    const sequentialStops = review.roundTripLegs.length > 1;

    return (
        <div className="space-y-2.5" data-testid="ownfleet-confirm-one-way">
            <CompactHeaderGrid review={review} />

            {sequentialStops ? (
                <ConfirmationSection
                    title="One Way Route (with stops)"
                    icon={Route}
                    tone="route"
                    aside={
                        <ConfirmationBadge tone="info">
                            {review.roundTripLegs.length} segments · 1 Bilty
                        </ConfirmationBadge>
                    }
                >
                    <ConfirmationDataTable
                        caption="One Way Route Legs"
                        testId="ownfleet-one-way-legs-table"
                        rows={review.roundTripLegs}
                        rowKey={(row) => String(row.seq)}
                        pageSize={COMPACT_TABLE_PAGE_SIZE}
                        columns={[
                            {
                                key: 'seq',
                                header: 'Leg',
                                render: (row) => (
                                    <span className="font-semibold">
                                        #{row.seq}
                                    </span>
                                ),
                            },
                            {
                                key: 'route',
                                header: 'Route',
                                render: (row) => (
                                    <span>
                                        {row.fromStation} → {row.toStation}
                                    </span>
                                ),
                            },
                            {
                                key: 'goods',
                                header: 'Cargo',
                                render: (row) =>
                                    row.isEmptyLeg
                                        ? 'Empty'
                                        : row.goodsLabel || 'Goods',
                            },
                            {
                                key: 'weight',
                                header: 'Act / Chg Wt',
                                align: 'right',
                                render: (row) =>
                                    row.isEmptyLeg
                                        ? '0.000 MT'
                                        : `${formatWeightMt(row.actualWeightMt)} / ${formatWeightMt(row.chargedWeightMt)}`,
                            },
                            ...(showFreight
                                ? [
                                      {
                                          key: 'freight',
                                          header: 'Freight',
                                          align: 'right' as const,
                                          render: (
                                              row: OwnFleetRoundTripLegReview,
                                          ) =>
                                              row.isEmptyLeg ? (
                                                  '₹0.00'
                                              ) : (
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
                    <ConfirmationSummaryCards
                        items={compactSummaryItems(review)}
                    />
                </ConfirmationSection>
            ) : (
                <>
                    <ConfirmationSection
                        title="One Way Route"
                        icon={MapPin}
                        tone="route"
                    >
                        <div className="grid items-center gap-3 md:grid-cols-3">
                            <ConfirmationInfoGrid
                                columns={2}
                                items={[
                                    {
                                        label: 'Consignor',
                                        value: review.consignor,
                                    },
                                    {
                                        label: 'Consignee',
                                        value: review.consignee,
                                    },
                                ]}
                            />
                            <div className="md:col-span-2">
                                <ConfirmationRoute
                                    from={review.from}
                                    to={review.to}
                                    fromLabel="Origin"
                                    toLabel="Destination"
                                />
                            </div>
                        </div>
                    </ConfirmationSection>

                    <ConfirmationSection title="Goods & Freight" icon={Package}>
                        <ConfirmationDataTable
                            caption="One Way Goods"
                            testId="ownfleet-one-way-goods"
                            rows={review.goods}
                            rowKey={(_r, idx) => String(idx)}
                            pageSize={COMPACT_TABLE_PAGE_SIZE}
                            columns={[
                                {
                                    key: 'goods',
                                    header: 'Goods',
                                    render: (row) => (
                                        <>
                                            <span className="font-medium">
                                                {row.goodsType}
                                            </span>
                                            {row.description ? (
                                                <span className="ml-1.5 text-xs text-muted-foreground">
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
                                    render: (row) =>
                                        formatWeightMt(row.actualWeightMt),
                                },
                                {
                                    key: 'charged',
                                    header: 'Charged Wt.',
                                    align: 'right',
                                    render: (row) =>
                                        formatWeightMt(row.chargedWeightMt),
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
                                              render: (
                                                  row: BiltyGoodsReview,
                                              ) => (
                                                  <FinancialValue
                                                      value={row.rate}
                                                      role="rate"
                                                      format="rate"
                                                  />
                                              ),
                                          },
                                          {
                                              key: 'freight',
                                              header: 'Freight',
                                              align: 'right' as const,
                                              render: (
                                                  row: BiltyGoodsReview,
                                              ) => (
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
                        <ConfirmationSummaryCards
                            items={compactSummaryItems(review)}
                        />
                    </ConfirmationSection>
                </>
            )}

            {review.additional.length > 0 ? (
                <ConfirmationSection title="Additional Details">
                    <ConfirmationInfoGrid
                        columns={4}
                        items={review.additional}
                    />
                </ConfirmationSection>
            ) : null}
        </div>
    );
}

function OwnFleetRoundTripCreateContent({
    review,
}: {
    review: OwnFleetCreateReview;
}) {
    const showFreight = review.totals.freight !== null;
    const biltyCount = review.roundTripLegs.filter(
        (leg) => !leg.isEmptyLeg,
    ).length;

    return (
        <div className="space-y-2.5" data-testid="ownfleet-confirm-round-trip">
            <CompactHeaderGrid review={review} />

            <ConfirmationSection
                title="Sequential Round Trip Legs"
                icon={Route}
                tone="route"
                aside={
                    <span className="flex flex-wrap items-center gap-1.5">
                        <ConfirmationBadge
                            tone="info"
                            testId="ownfleet-round-trip-bilty-count"
                        >
                            {biltyCount === 1
                                ? '1 Bilty'
                                : `${biltyCount} Bilties (per loaded segment)`}
                        </ConfirmationBadge>
                        <ConfirmationBadge
                            tone={
                                review.roundTripClosedLoop
                                    ? 'success'
                                    : 'warning'
                            }
                        >
                            {review.roundTripClosedLoop
                                ? 'Closed Loop'
                                : 'Must return to Origin'}
                        </ConfirmationBadge>
                    </span>
                }
            >
                <ConfirmationDataTable
                    caption="Round Trip Route Legs"
                    testId="ownfleet-round-trip-legs-table"
                    rows={review.roundTripLegs}
                    rowKey={(row) => String(row.seq)}
                    pageSize={COMPACT_TABLE_PAGE_SIZE}
                    columns={[
                        {
                            key: 'seq',
                            header: 'Leg',
                            render: (row) => (
                                <span className="font-semibold">
                                    {row.isEmptyLeg
                                        ? `#${row.seq} Empty`
                                        : row.isReturnLeg
                                          ? `#${row.seq} Return to Origin`
                                          : `#${row.seq} Segment`}
                                </span>
                            ),
                        },
                        {
                            key: 'route',
                            header: 'Route',
                            render: (row) => (
                                <span>
                                    {row.fromStation} → {row.toStation}
                                </span>
                            ),
                        },
                        {
                            key: 'customer',
                            header: 'Billing Customer',
                            render: (row) => row.billingCustomer,
                        },
                        {
                            key: 'goods',
                            header: 'Cargo / Status',
                            render: (row) =>
                                row.isEmptyLeg ? (
                                    <span className="text-xs text-muted-foreground">
                                        Empty deadhead
                                    </span>
                                ) : (
                                    <span>{row.goodsLabel || 'Goods'}</span>
                                ),
                        },
                        {
                            key: 'weight',
                            header: 'Act / Chg Wt',
                            align: 'right',
                            render: (row) =>
                                row.isEmptyLeg
                                    ? '0.000 MT'
                                    : `${formatWeightMt(row.actualWeightMt)} / ${formatWeightMt(row.chargedWeightMt)}`,
                        },
                        {
                            key: 'distance',
                            header: 'Dist',
                            align: 'right',
                            render: (row) =>
                                row.distanceKm ? `${row.distanceKm} KM` : '—',
                        },
                        ...(showFreight
                            ? [
                                  {
                                      key: 'freight',
                                      header: 'Freight',
                                      align: 'right' as const,
                                      render: (
                                          row: OwnFleetRoundTripLegReview,
                                      ) =>
                                          row.isEmptyLeg ? (
                                              '₹0.00'
                                          ) : (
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
                <ConfirmationSummaryCards items={compactSummaryItems(review)} />
            </ConfirmationSection>
        </div>
    );
}

function OwnFleetMultiPointCreateContent({
    review,
}: {
    review: OwnFleetCreateReview;
}) {
    const showFreight = review.totals.freight !== null;

    return (
        <div className="space-y-2.5" data-testid="ownfleet-confirm-multi-point">
            <CompactHeaderGrid review={review} />

            <div className="grid gap-2.5 lg:grid-cols-2">
                <ConfirmationSection
                    title={`Pickups (${review.multiPointPickupsSummary.length})`}
                    icon={MapPin}
                    tone="route"
                >
                    <ConfirmationInfoGrid
                        columns={2}
                        items={review.multiPointPickupsSummary.map((p) => ({
                            label: `${p.code} · ${formatDisplayDate(p.pickupDate)}`,
                            value: `${p.station} (${formatWeightMt(p.weightMt)})`,
                        }))}
                    />
                </ConfirmationSection>

                <ConfirmationSection
                    title={`Deliveries (${review.multiPointDropsSummary.length})`}
                    icon={MapPin}
                    tone="route"
                >
                    <ConfirmationInfoGrid
                        columns={2}
                        items={review.multiPointDropsSummary.map((d) => ({
                            label: d.code,
                            value: `${d.station} (${formatWeightMt(d.weightMt)})`,
                        }))}
                    />
                </ConfirmationSection>
            </div>

            <ConfirmationSection
                title={`Generated Bilties (${review.generatedBilties.length})`}
                icon={Package}
                aside={
                    <ConfirmationBadge tone="info">
                        Atomic save on shared Trip
                    </ConfirmationBadge>
                }
            >
                <ConfirmationDataTable
                    caption="Multi-Point Generated Bilties"
                    testId="ownfleet-multi-point-bilties-table"
                    rows={review.generatedBilties}
                    rowKey={(row) =>
                        `${row.seq}-${row.pickupCode}-${row.dropCode}`
                    }
                    pageSize={COMPACT_TABLE_PAGE_SIZE}
                    columns={[
                        {
                            key: 'seq',
                            header: 'Bilty',
                            render: (row) => (
                                <span className="font-semibold">
                                    #{row.seq} ({row.pickupCode}→{row.dropCode})
                                </span>
                            ),
                        },
                        {
                            key: 'route',
                            header: 'Route',
                            render: (row) =>
                                `${row.fromStationName} → ${row.toStationName}`,
                        },
                        {
                            key: 'parties',
                            header: 'Consignor → Consignee',
                            render: (row) =>
                                `${row.consignorName} → ${row.consigneeName}`,
                        },
                        {
                            key: 'weight',
                            header: 'Act / Chg Wt',
                            align: 'right',
                            render: (row) =>
                                `${formatWeightMt(row.actualWeightMt)} / ${formatWeightMt(row.chargedWeightMt)}`,
                        },
                        ...(showFreight
                            ? [
                                  {
                                      key: 'rate',
                                      header: 'Rate',
                                      align: 'right' as const,
                                      render: (
                                          row: MultiPointGeneratedBiltyPreview,
                                      ) => (
                                          <span className="text-xs">
                                              {freightRateTypeLabel(
                                                  row.rateType,
                                              )}{' '}
                                              @ {row.rate}
                                          </span>
                                      ),
                                  },
                                  {
                                      key: 'freight',
                                      header: 'Freight',
                                      align: 'right' as const,
                                      render: (
                                          row: MultiPointGeneratedBiltyPreview,
                                      ) => (
                                          <FinancialValue
                                              value={row.freightAmount}
                                              role="customerFreight"
                                          />
                                      ),
                                  },
                              ]
                            : []),
                    ]}
                />
                <ConfirmationSummaryCards items={compactSummaryItems(review)} />
            </ConfirmationSection>
        </div>
    );
}

function OwnFleetEditContent({ review }: { review: OwnFleetEditReview }) {
    const showFreight = review.totals.freight !== null;

    return (
        <div
            className="space-y-2.5"
            data-testid={`ownfleet-confirm-edit-${review.tripType}`}
        >
            <ConfirmationSection
                title="OwnFleet Bilty & Trip Summary"
                icon={FileText}
                tone="business"
                aside={
                    <TripTypeBadges
                        tripTypeLabel={review.tripTypeLabel}
                        extra={
                            review.tripType === 'multi_point'
                                ? `${review.generatedBiltiesCount} Bilties`
                                : review.tripType === 'round_trip'
                                  ? `${review.roundTripLegsCount} Legs`
                                  : null
                        }
                    />
                }
            >
                <ConfirmationInfoGrid
                    columns={4}
                    items={[
                        { label: 'Bilty No.', value: review.biltyNumber },
                        {
                            label: 'Bilty Date',
                            value: formatDisplayDate(review.biltyDate),
                        },
                        { label: 'Vehicle', value: review.vehicle },
                        { label: 'Driver', value: review.driver },
                        { label: 'Customer', value: review.customer },
                        { label: 'Route', value: review.routeLabel },
                        {
                            label: 'Actual / Charged Wt',
                            value: `${formatWeightMt(review.totals.actualWeightMt)} / ${formatWeightMt(review.totals.chargedWeightMt)}`,
                        },
                        ...(showFreight
                            ? [
                                  {
                                      label: 'Freight / Diesel / Adv.',
                                      value: `${formatAmount(review.totals.freight)} · ${formatAmount(review.totals.dieselBudget)} · ${formatAmount(review.totals.driverAdvance)}`,
                                  },
                              ]
                            : []),
                    ]}
                />
            </ConfirmationSection>

            {review.changes.length > 0 ? (
                <ChangeComparisonTable changes={review.changes} />
            ) : (
                <p className="rounded-md border border-dashed border-border px-3 py-2 text-sm text-muted-foreground">
                    No field changes detected. You can still confirm to re-sync
                    or click Back to Edit.
                </p>
            )}
        </div>
    );
}
