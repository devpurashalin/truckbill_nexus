import {
    AlertTriangle,
    ArrowRight,
    CheckCircle2,
    CornerDownLeft,
    Plus,
    RotateCcw,
    Trash2,
} from 'lucide-react';
import InputError from '@/components/input-error';
import {
    SearchablePartySelect,
    type PartyOption,
} from '@/components/searchable-party-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    computeFreightPreview,
    isUnitsRequired,
    type BiltyGoodsFieldSource,
} from '@/lib/bilty-goods';
import {
    formatAmount,
    formatQuantity,
    formatWeightMt,
} from '@/lib/display-format';
import { FREIGHT_RATE_TYPE_OPTIONS } from '@/lib/freight-rate-type-options';
import { mtToKg } from '@/lib/operational-weight';
import {
    classifyLegLoad,
    emptyRoundTripLeg,
    roundTripLegBillingCustomerId,
    summarizeRoundTripLegs,
    syncRoundTripLegGoods,
    type RoundTripLegDraft,
} from '@/lib/ownfleet-trip';
import { cn } from '@/lib/utils';
import {
    LrfInnerPanel,
    LrfSummaryMetrics,
} from '@/pages/branch/lorry-receipts/lr-form-sections';

type NamedOption = { id: string; name: string };
type RateOption = { value: string; label: string };
type ChargeRow = { description: string; amount: string };

type Props = {
    legs: RoundTripLegDraft[];
    onChangeLegs: (next: RoundTripLegDraft[]) => void;
    charges: ChargeRow[];
    onChangeCharges: (next: ChargeRow[]) => void;
    stations: NamedOption[];
    consignors: PartyOption[];
    consignees: PartyOption[];
    billingCustomers: PartyOption[];
    /** Receipt Details Billing Customer; each loaded Round Trip segment defaults to it. */
    outwardBillingCustomerId: string;
    /** one_way: open route. round_trip: last stop locked to Origin with per-segment customers. */
    tripType?: 'one_way' | 'round_trip';
    goodsTypes: NamedOption[];
    packageTypes: NamedOption[];
    rateTypeOptions: RateOption[];
    truckCapacityMt?: string | null;
    defaultPickupDate: string;
    mayViewFreight: boolean;
    canQuickCreateStations?: boolean;
    canQuickCreateCatalogues?: boolean;
    onQuickCreateStation?: (onCreatedId: (stationId: string) => void) => void;
    onQuickCreateCatalogue?: (
        kind: 'goods' | 'package',
        onCreatedId: (itemId: string) => void,
    ) => void;
    partiesOptionsUrl?: string | null;
    partiesStoreUrl?: string | null;
    partiesCreateUrl?: string | null;
    errors: Record<string, string | undefined>;
};

const fieldClass =
    'flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm';

export function OwnFleetRoundTripSection({
    legs,
    onChangeLegs,
    charges,
    onChangeCharges,
    stations,
    consignors,
    consignees,
    billingCustomers,
    outwardBillingCustomerId,
    tripType = 'round_trip',
    goodsTypes,
    packageTypes,
    rateTypeOptions,
    truckCapacityMt,
    defaultPickupDate,
    mayViewFreight,
    canQuickCreateStations = false,
    canQuickCreateCatalogues = false,
    onQuickCreateStation,
    onQuickCreateCatalogue,
    partiesOptionsUrl,
    partiesStoreUrl,
    partiesCreateUrl,
    errors,
}: Props) {
    const allowedRateTypes = rateTypeOptions.filter((opt) =>
        FREIGHT_RATE_TYPE_OPTIONS.some((f) => f.value === opt.value),
    );
    const activeRateOptions =
        allowedRateTypes.length > 0 ? allowedRateTypes : rateTypeOptions;

    const summary = summarizeRoundTripLegs(legs, truckCapacityMt);
    const stationName = (id: string) =>
        stations.find((s) => s.id === id)?.name || 'Select';

    const updateLeg = (
        index: number,
        patch: Partial<RoundTripLegDraft>,
        source?: BiltyGoodsFieldSource,
    ) => {
        const next = legs.map((leg, i) => {
            if (i !== index) {
                return leg;
            }
            return source
                ? syncRoundTripLegGoods(leg, patch, source)
                : { ...leg, ...patch };
        });

        // Maintain sequential chain: Leg[i+1].from_station_id follows Leg[i].to_station_id
        if (patch.to_station_id !== undefined && index + 1 < next.length) {
            next[index + 1] = {
                ...next[index + 1],
                from_station_id: patch.to_station_id,
            };
        }

        // If Leg 0 origin changed and last leg is marked return leg, keep closed loop if it matched prior origin
        if (
            index === 0 &&
            patch.from_station_id !== undefined &&
            next.length >= 2 &&
            next[next.length - 1].is_return_leg &&
            (next[next.length - 1].to_station_id === '' ||
                next[next.length - 1].to_station_id ===
                    legs[0]?.from_station_id)
        ) {
            next[next.length - 1] = {
                ...next[next.length - 1],
                to_station_id: patch.from_station_id,
            };
        }

        onChangeLegs(next);
    };

    const addIntermediateStop = () => {
        if (tripType === 'one_way') {
            const previous = legs[legs.length - 1];
            onChangeLegs([
                ...(legs.length > 0
                    ? legs
                    : [emptyRoundTripLeg(defaultPickupDate)]),
                emptyRoundTripLeg(defaultPickupDate, {
                    from_station_id: previous?.to_station_id ?? '',
                    to_station_id: '',
                    pickup_date: previous?.pickup_date || defaultPickupDate,
                    is_return_leg: false,
                    is_empty_leg: false,
                }),
            ]);
            return;
        }

        if (legs.length < 2) {
            const origin = legs[0]?.from_station_id ?? '';
            const firstDest = legs[0]?.to_station_id ?? '';
            onChangeLegs([
                ...(legs.length === 1
                    ? legs
                    : [emptyRoundTripLeg(defaultPickupDate)]),
                emptyRoundTripLeg(defaultPickupDate, {
                    from_station_id: firstDest,
                    to_station_id: origin,
                    is_return_leg: true,
                    is_empty_leg: true,
                }),
            ]);
            return;
        }

        const insertAt = legs.length - 1;
        const prevLeg = legs[insertAt - 1];
        const returnLeg = legs[insertAt];
        const newMidLeg = emptyRoundTripLeg(defaultPickupDate, {
            from_station_id: prevLeg.to_station_id,
            to_station_id: '',
            pickup_date: prevLeg.pickup_date || defaultPickupDate,
            is_return_leg: false,
            is_empty_leg: false,
        });

        const next = [
            ...legs.slice(0, insertAt),
            newMidLeg,
            {
                ...returnLeg,
                from_station_id: newMidLeg.to_station_id,
                is_return_leg: true,
            },
        ];
        onChangeLegs(next);
    };

    const handleReturnToSource = () => {
        const originId = legs[0]?.from_station_id ?? '';
        if (!originId) {
            return;
        }
        if (legs.length === 0) {
            return;
        }
        const lastIndex = legs.length - 1;
        const lastLeg = legs[lastIndex];
        if (lastIndex === 0 || lastLeg.to_station_id !== originId) {
            if (lastIndex >= 1 && lastLeg.is_return_leg) {
                onChangeLegs(
                    legs.map((l, idx) =>
                        idx === lastIndex
                            ? {
                                  ...l,
                                  to_station_id: originId,
                                  is_return_leg: true,
                              }
                            : l,
                    ),
                );
                return;
            }
            onChangeLegs([
                ...legs.map((l) => ({ ...l, is_return_leg: false })),
                emptyRoundTripLeg(defaultPickupDate, {
                    from_station_id: lastLeg.to_station_id,
                    to_station_id: originId,
                    pickup_date: lastLeg.pickup_date || defaultPickupDate,
                    is_return_leg: true,
                    is_empty_leg: true,
                }),
            ]);
        }
    };

    const removeLeg = (index: number) => {
        const minimumLegs = tripType === 'one_way' ? 1 : 2;
        if (legs.length <= minimumLegs || index === 0) {
            return;
        }
        const filtered = legs.filter((_, i) => i !== index);
        const rechained = filtered.map((leg, idx) => ({
            ...leg,
            from_station_id:
                idx > 0 ? filtered[idx - 1].to_station_id : leg.from_station_id,
            is_return_leg:
                tripType === 'round_trip' && idx === filtered.length - 1,
        }));
        onChangeLegs(rechained);
    };

    const firstFrom = legs[0]?.from_station_id ?? '';
    const firstTo = legs[0]?.to_station_id ?? '';
    const additionalTotal = charges.reduce((sum, c) => {
        const val = Number(c.amount);
        return Number.isFinite(val) ? sum + val : sum;
    }, 0);

    return (
        <div
            className="space-y-3"
            data-testid={
                tripType === 'one_way'
                    ? 'ownfleet-one-way-section'
                    : 'ownfleet-round-trip-section'
            }
        >
            {/* Hidden lead route compatibility inputs */}
            <input type="hidden" name="from_station_id" value={firstFrom} />
            <input type="hidden" name="to_station_id" value={firstTo} />
            <input
                type="hidden"
                name="consignor_party_id"
                value={legs[0]?.consignor_party_id ?? ''}
            />
            <input
                type="hidden"
                name="consignee_party_id"
                value={legs[0]?.consignee_party_id ?? ''}
            />

            {/* Route Loop Header Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-emerald-950">
                        Sequential Journey:
                    </span>
                    <div className="flex flex-wrap items-center gap-1 font-medium text-slate-800">
                        <span>
                            {stationName(legs[0]?.from_station_id ?? '')}
                        </span>
                        {legs.map((leg, i) => (
                            <span
                                key={leg._key}
                                className="inline-flex items-center gap-1"
                            >
                                <ArrowRight
                                    className="size-3 text-emerald-700"
                                    aria-hidden
                                />
                                <span
                                    className={cn(
                                        i === legs.length - 1 &&
                                            summary.isClosedLoop
                                            ? 'font-semibold text-emerald-800'
                                            : undefined,
                                    )}
                                >
                                    {stationName(leg.to_station_id)}
                                </span>
                            </span>
                        ))}
                    </div>
                    {tripType === 'one_way' ? (
                        summary.isClosedLoop && firstFrom ? (
                            <Badge
                                variant="outline"
                                className="gap-1 border-amber-400 bg-amber-50 text-[11px] text-amber-900"
                            >
                                <AlertTriangle className="size-3" aria-hidden />
                                One Way must not return to Origin
                            </Badge>
                        ) : (
                            <Badge
                                variant="outline"
                                className="border-sky-300 bg-sky-50 text-[11px] text-sky-900"
                            >
                                Open route
                            </Badge>
                        )
                    ) : summary.isClosedLoop ? (
                        <Badge className="gap-1 bg-emerald-700 text-[11px] text-white">
                            <CheckCircle2 className="size-3" aria-hidden />
                            Closed Round Trip
                        </Badge>
                    ) : (
                        <Badge
                            variant="outline"
                            className="gap-1 border-amber-400 bg-amber-50 text-[11px] text-amber-900"
                        >
                            <AlertTriangle className="size-3" aria-hidden />
                            Final leg must return to{' '}
                            {stationName(legs[0]?.from_station_id ?? '')}
                        </Badge>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {tripType === 'round_trip' &&
                    !summary.isClosedLoop &&
                    firstFrom ? (
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 gap-1 border-emerald-300 bg-white text-xs text-emerald-800 hover:bg-emerald-50"
                            onClick={handleReturnToSource}
                            data-testid="round-trip-return-to-source"
                        >
                            <RotateCcw className="size-3" aria-hidden />
                            Return to Source
                        </Button>
                    ) : null}
                    <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="h-7 gap-1 text-xs"
                        onClick={addIntermediateStop}
                        data-testid="round-trip-add-stop"
                    >
                        <Plus className="size-3" aria-hidden />
                        Add Intermediate Stop
                    </Button>
                </div>
            </div>

            <InputError message={errors.route_legs} />

            {/* Sequential Route Leg Cards */}
            <div className="space-y-3">
                {legs.map((leg, index) => {
                    const isFirst = index === 0;
                    const isLast = index === legs.length - 1;
                    const legLabel =
                        tripType === 'one_way'
                            ? isFirst
                                ? 'Leg 1 · Origin → Stop / Destination'
                                : isLast
                                  ? `Leg ${index + 1} · Final Destination`
                                  : `Leg ${index + 1} · Intermediate Stop`
                            : isFirst
                              ? 'Leg 1 · From Origin'
                              : isLast
                                ? `Leg ${index + 1} · Return to Origin`
                                : `Leg ${index + 1} · Intermediate Stop`;
                    const loadBadge = classifyLegLoad(
                        leg.actual_weight,
                        truckCapacityMt,
                        leg.is_empty_leg,
                    );
                    const legFreight = leg.is_empty_leg
                        ? 0
                        : (computeFreightPreview(leg) ?? 0);
                    const billsOwnCustomer =
                        tripType === 'round_trip' && !leg.is_empty_leg;

                    return (
                        <div
                            key={leg._key}
                            data-testid={`round-trip-leg-${index}`}
                            className={cn(
                                'space-y-3 rounded-lg border p-3',
                                leg.is_empty_leg
                                    ? 'border-slate-300 bg-slate-50/70'
                                    : isLast
                                      ? 'border-emerald-200 bg-white'
                                      : 'border-border bg-white',
                            )}
                        >
                            {/* Hidden form fields for this leg */}
                            <input
                                type="hidden"
                                name={`route_legs[${index}][is_return_leg]`}
                                value={
                                    tripType === 'round_trip' && isLast
                                        ? '1'
                                        : '0'
                                }
                            />
                            {tripType === 'round_trip' && isLast ? (
                                <input
                                    type="hidden"
                                    name={`route_legs[${index}][to_station_id]`}
                                    value={legs[0]?.from_station_id ?? ''}
                                />
                            ) : null}
                            <input
                                type="hidden"
                                name={`route_legs[${index}][is_empty_leg]`}
                                value={leg.is_empty_leg ? '1' : '0'}
                            />

                            {/* Leg Header */}
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-2">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                                        {tripType === 'round_trip' && isLast ? (
                                            <CornerDownLeft
                                                className="size-3.5 text-emerald-700"
                                                aria-hidden
                                            />
                                        ) : null}
                                        {legLabel}
                                    </span>
                                    <Badge
                                        variant="outline"
                                        className={cn(
                                            'text-[11px]',
                                            loadBadge.status === 'OVERLOAD'
                                                ? 'border-red-300 bg-red-50 text-red-800'
                                                : loadBadge.status === 'FULL'
                                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                                  : loadBadge.status === 'EMPTY'
                                                    ? 'border-slate-300 bg-slate-100 text-slate-700'
                                                    : 'border-blue-300 bg-blue-50 text-blue-800',
                                        )}
                                    >
                                        {loadBadge.label}
                                    </Badge>
                                </div>

                                <div className="flex flex-wrap items-center gap-3">
                                    {tripType === 'round_trip' && !isFirst ? (
                                        <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700">
                                            <input
                                                type="checkbox"
                                                data-testid={`round-trip-leg-${index}-empty-toggle`}
                                                checked={leg.is_empty_leg}
                                                onChange={(e) =>
                                                    updateLeg(index, {
                                                        is_empty_leg:
                                                            e.target.checked,
                                                    })
                                                }
                                            />
                                            Empty segment (no cargo)
                                        </label>
                                    ) : null}

                                    {(tripType === 'one_way'
                                        ? legs.length > 1
                                        : legs.length > 2) && !isFirst ? (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="destructive"
                                            className="h-7 gap-1 px-2 text-xs"
                                            onClick={() => removeLeg(index)}
                                        >
                                            <Trash2
                                                className="size-3"
                                                aria-hidden
                                            />
                                            Remove
                                        </Button>
                                    ) : null}
                                </div>
                            </div>

                            {/* Route & Party Row */}
                            <div
                                className={cn(
                                    'grid gap-3 sm:grid-cols-2',
                                    billsOwnCustomer
                                        ? 'lg:grid-cols-6'
                                        : 'lg:grid-cols-5',
                                )}
                            >
                                <div className="space-y-1">
                                    <div className="flex items-center justify-between gap-1">
                                        <Label
                                            htmlFor={`leg_${index}_from_station`}
                                            className="text-xs"
                                            required
                                        >
                                            From Station
                                        </Label>
                                        {isFirst &&
                                        canQuickCreateStations &&
                                        onQuickCreateStation ? (
                                            <button
                                                type="button"
                                                className="text-[11px] font-medium text-[#2D8CFF] hover:underline"
                                                onClick={() =>
                                                    onQuickCreateStation(
                                                        (stationId) =>
                                                            updateLeg(index, {
                                                                from_station_id:
                                                                    stationId,
                                                            }),
                                                    )
                                                }
                                            >
                                                + Add
                                            </button>
                                        ) : null}
                                    </div>
                                    {isFirst ? (
                                        <select
                                            id={`leg_${index}_from_station`}
                                            name={`route_legs[${index}][from_station_id]`}
                                            className={fieldClass}
                                            value={leg.from_station_id}
                                            onChange={(e) =>
                                                updateLeg(index, {
                                                    from_station_id:
                                                        e.target.value,
                                                })
                                            }
                                            required
                                        >
                                            <option value="">Select</option>
                                            {stations.map((s) => (
                                                <option key={s.id} value={s.id}>
                                                    {s.name}
                                                </option>
                                            ))}
                                        </select>
                                    ) : (
                                        <>
                                            <input
                                                type="hidden"
                                                name={`route_legs[${index}][from_station_id]`}
                                                value={leg.from_station_id}
                                            />
                                            <div className="flex h-9 items-center rounded-md border border-dashed border-slate-300 bg-slate-50 px-3 text-sm text-slate-700">
                                                <span className="truncate">
                                                    {stationName(
                                                        leg.from_station_id,
                                                    )}{' '}
                                                    (chained)
                                                </span>
                                            </div>
                                        </>
                                    )}
                                    <InputError
                                        message={
                                            errors[
                                                `route_legs.${index}.from_station_id`
                                            ]
                                        }
                                    />
                                </div>

                                <div className="space-y-1">
                                    <div className="flex items-center justify-between gap-1">
                                        <Label
                                            htmlFor={`leg_${index}_to_station`}
                                            className="text-xs"
                                            required
                                        >
                                            To Station
                                        </Label>
                                        {canQuickCreateStations &&
                                        onQuickCreateStation ? (
                                            <button
                                                type="button"
                                                className="text-[11px] font-medium text-[#2D8CFF] hover:underline"
                                                onClick={() =>
                                                    onQuickCreateStation(
                                                        (stationId) =>
                                                            updateLeg(index, {
                                                                to_station_id:
                                                                    stationId,
                                                            }),
                                                    )
                                                }
                                            >
                                                + Add
                                            </button>
                                        ) : null}
                                    </div>
                                    <select
                                        id={`leg_${index}_to_station`}
                                        name={`route_legs[${index}][to_station_id]`}
                                        className={fieldClass}
                                        value={
                                            tripType === 'round_trip' && isLast
                                                ? (legs[0]?.from_station_id ??
                                                  leg.to_station_id)
                                                : leg.to_station_id
                                        }
                                        onChange={(e) =>
                                            updateLeg(index, {
                                                to_station_id: e.target.value,
                                            })
                                        }
                                        disabled={
                                            tripType === 'round_trip' && isLast
                                        }
                                        required
                                    >
                                        <option value="">Select</option>
                                        {stations.map((s) => (
                                            <option key={s.id} value={s.id}>
                                                {s.name}
                                            </option>
                                        ))}
                                    </select>
                                    <InputError
                                        message={
                                            errors[
                                                `route_legs.${index}.to_station_id`
                                            ]
                                        }
                                    />
                                </div>

                                <div className="space-y-1">
                                    <SearchablePartySelect
                                        id={`leg_${index}_consignor`}
                                        name={`route_legs[${index}][consignor_party_id]`}
                                        label="Consignor (optional)"
                                        options={consignors}
                                        searchUrl={partiesOptionsUrl}
                                        role="consignor"
                                        createStoreUrl={partiesStoreUrl}
                                        createHref={partiesCreateUrl}
                                        createLabel="Add"
                                        createRole="consignor"
                                        value={leg.consignor_party_id}
                                        onValueChange={(val) =>
                                            updateLeg(index, {
                                                consignor_party_id: val,
                                            })
                                        }
                                        emptyMessage="Search consignor…"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <SearchablePartySelect
                                        id={`leg_${index}_consignee`}
                                        name={`route_legs[${index}][consignee_party_id]`}
                                        label="Consignee (optional)"
                                        options={consignees}
                                        searchUrl={partiesOptionsUrl}
                                        role="consignee"
                                        createStoreUrl={partiesStoreUrl}
                                        createHref={partiesCreateUrl}
                                        createLabel="Add"
                                        createRole="consignee"
                                        value={leg.consignee_party_id}
                                        onValueChange={(val) =>
                                            updateLeg(index, {
                                                consignee_party_id: val,
                                            })
                                        }
                                        emptyMessage="Search consignee…"
                                    />
                                </div>

                                {billsOwnCustomer ? (
                                    <div
                                        className="space-y-1"
                                        data-testid={`round-trip-segment-${index}-billing-customer`}
                                    >
                                        <SearchablePartySelect
                                            id={`leg_${index}_billing_customer`}
                                            name={`route_legs[${index}][billing_customer_party_id]`}
                                            label="Segment Billing Customer"
                                            options={billingCustomers}
                                            searchUrl={partiesOptionsUrl}
                                            role="customer"
                                            createStoreUrl={partiesStoreUrl}
                                            createHref={partiesCreateUrl}
                                            createLabel="Add"
                                            createRole="customer"
                                            required
                                            value={roundTripLegBillingCustomerId(
                                                leg,
                                                true,
                                                outwardBillingCustomerId,
                                            )}
                                            onPartyChange={(party) =>
                                                updateLeg(index, {
                                                    billing_customer_party_id:
                                                        party === null ||
                                                        party.id ===
                                                            outwardBillingCustomerId
                                                            ? ''
                                                            : party.id,
                                                    billing_customer_name:
                                                        party?.name ?? '',
                                                })
                                            }
                                            emptyMessage="Search customer…"
                                            error={
                                                errors[
                                                    `route_legs.${index}.billing_customer_party_id`
                                                ]
                                            }
                                        />
                                        <p className="text-[11px] text-muted-foreground">
                                            {leg.billing_customer_party_id ===
                                            ''
                                                ? 'Same as Receipt Details. Own Bilty on this Trip.'
                                                : 'Own Bilty on this Trip.'}
                                        </p>
                                    </div>
                                ) : null}

                                <div className="space-y-1">
                                    <Label
                                        htmlFor={`leg_${index}_pickup_date`}
                                        className="text-xs"
                                    >
                                        Pickup Date
                                    </Label>
                                    <Input
                                        id={`leg_${index}_pickup_date`}
                                        name={`route_legs[${index}][pickup_date]`}
                                        type="date"
                                        min={
                                            index > 0
                                                ? legs[index - 1].pickup_date ||
                                                  undefined
                                                : undefined
                                        }
                                        className="h-9"
                                        value={leg.pickup_date}
                                        onChange={(e) =>
                                            updateLeg(index, {
                                                pickup_date: e.target.value,
                                            })
                                        }
                                    />
                                </div>
                            </div>

                            {/* Cargo & Freight Inputs (hidden cleanly on Empty Return legs) */}
                            {!leg.is_empty_leg ? (
                                <>
                                    <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
                                        <div className="space-y-1">
                                            <div className="flex items-center justify-between gap-1">
                                                <Label className="text-xs">
                                                    Goods Type
                                                </Label>
                                                {canQuickCreateCatalogues &&
                                                onQuickCreateCatalogue ? (
                                                    <button
                                                        type="button"
                                                        className="text-[11px] font-medium text-[#2D8CFF] hover:underline"
                                                        onClick={() =>
                                                            onQuickCreateCatalogue(
                                                                'goods',
                                                                (itemId) =>
                                                                    updateLeg(
                                                                        index,
                                                                        {
                                                                            goods_type_id:
                                                                                itemId,
                                                                        },
                                                                        'other',
                                                                    ),
                                                            )
                                                        }
                                                    >
                                                        + Add
                                                    </button>
                                                ) : null}
                                            </div>
                                            <select
                                                name={`route_legs[${index}][goods_type_id]`}
                                                className={fieldClass}
                                                value={leg.goods_type_id}
                                                onChange={(e) =>
                                                    updateLeg(
                                                        index,
                                                        {
                                                            goods_type_id:
                                                                e.target.value,
                                                        },
                                                        'other',
                                                    )
                                                }
                                            >
                                                <option value="">Select</option>
                                                {goodsTypes.map((g) => (
                                                    <option
                                                        key={g.id}
                                                        value={g.id}
                                                    >
                                                        {g.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div className="space-y-1">
                                            <div className="flex items-center justify-between gap-1">
                                                <Label className="text-xs">
                                                    Package Type
                                                </Label>
                                                {canQuickCreateCatalogues &&
                                                onQuickCreateCatalogue ? (
                                                    <button
                                                        type="button"
                                                        className="text-[11px] font-medium text-[#2D8CFF] hover:underline"
                                                        onClick={() =>
                                                            onQuickCreateCatalogue(
                                                                'package',
                                                                (itemId) =>
                                                                    updateLeg(
                                                                        index,
                                                                        {
                                                                            package_type_id:
                                                                                itemId,
                                                                        },
                                                                        'other',
                                                                    ),
                                                            )
                                                        }
                                                    >
                                                        + Add
                                                    </button>
                                                ) : null}
                                            </div>
                                            <select
                                                name={`route_legs[${index}][package_type_id]`}
                                                className={fieldClass}
                                                value={leg.package_type_id}
                                                onChange={(e) =>
                                                    updateLeg(
                                                        index,
                                                        {
                                                            package_type_id:
                                                                e.target.value,
                                                        },
                                                        'other',
                                                    )
                                                }
                                            >
                                                <option value="">Select</option>
                                                {packageTypes.map((p) => (
                                                    <option
                                                        key={p.id}
                                                        value={p.id}
                                                    >
                                                        {p.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div className="space-y-1">
                                            <Label
                                                htmlFor={`leg_${index}_units`}
                                                className="text-xs"
                                                required={isUnitsRequired(leg)}
                                            >
                                                No. of Units
                                            </Label>
                                            <Input
                                                id={`leg_${index}_units`}
                                                name={`route_legs[${index}][package_count]`}
                                                type="number"
                                                min="1"
                                                step="1"
                                                required={isUnitsRequired(leg)}
                                                className="h-9"
                                                value={leg.package_count}
                                                onChange={(e) =>
                                                    updateLeg(
                                                        index,
                                                        {
                                                            package_count:
                                                                e.target.value,
                                                        },
                                                        'package_count',
                                                    )
                                                }
                                            />
                                        </div>

                                        <div className="space-y-1">
                                            <Label className="text-xs">
                                                Wt./Unit (MT)
                                            </Label>
                                            <Input
                                                type="number"
                                                min="0"
                                                step="0.001"
                                                className="h-9"
                                                value={leg.weight_per_unit}
                                                onChange={(e) =>
                                                    updateLeg(
                                                        index,
                                                        {
                                                            weight_per_unit:
                                                                e.target.value,
                                                        },
                                                        'weight_per_unit',
                                                    )
                                                }
                                            />
                                        </div>

                                        <div className="space-y-1">
                                            <Label
                                                htmlFor={`leg_${index}_actual_weight`}
                                                className="text-xs"
                                                required
                                            >
                                                Actual Weight (MT)
                                            </Label>
                                            <input
                                                type="hidden"
                                                name={`route_legs[${index}][actual_weight]`}
                                                value={mtToKg(
                                                    leg.actual_weight,
                                                )}
                                            />
                                            <Input
                                                id={`leg_${index}_actual_weight`}
                                                type="number"
                                                min="0.001"
                                                step="0.001"
                                                required
                                                className="h-9"
                                                value={leg.actual_weight}
                                                onChange={(e) =>
                                                    updateLeg(
                                                        index,
                                                        {
                                                            actual_weight:
                                                                e.target.value,
                                                        },
                                                        'actual_weight',
                                                    )
                                                }
                                            />
                                            <InputError
                                                message={
                                                    errors[
                                                        `route_legs.${index}.actual_weight`
                                                    ]
                                                }
                                            />
                                        </div>

                                        <div className="space-y-1">
                                            <div className="flex items-center justify-between gap-1">
                                                <Label
                                                    htmlFor={`leg_${index}_charged_weight`}
                                                    className="text-xs"
                                                    required
                                                >
                                                    Charged Weight (MT)
                                                </Label>
                                                {leg.charged_weight !==
                                                    leg.actual_weight &&
                                                leg.actual_weight !== '' ? (
                                                    <button
                                                        type="button"
                                                        className="text-[11px] font-medium text-[#2A6FDB] underline"
                                                        onClick={() =>
                                                            updateLeg(
                                                                index,
                                                                {},
                                                                'match_actual',
                                                            )
                                                        }
                                                    >
                                                        Match Actual
                                                    </button>
                                                ) : null}
                                            </div>
                                            <input
                                                type="hidden"
                                                name={`route_legs[${index}][charged_weight]`}
                                                value={mtToKg(
                                                    leg.charged_weight,
                                                )}
                                            />
                                            <Input
                                                id={`leg_${index}_charged_weight`}
                                                type="number"
                                                min="0.001"
                                                step="0.001"
                                                required
                                                className="h-9"
                                                value={leg.charged_weight}
                                                onChange={(e) =>
                                                    updateLeg(
                                                        index,
                                                        {
                                                            charged_weight:
                                                                e.target.value,
                                                        },
                                                        'charged_weight',
                                                    )
                                                }
                                            />
                                            <InputError
                                                message={
                                                    errors[
                                                        `route_legs.${index}.charged_weight`
                                                    ]
                                                }
                                            />
                                        </div>
                                    </div>

                                    <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-12">
                                        {mayViewFreight ? (
                                            <>
                                                <div className="space-y-1 xl:col-span-3">
                                                    <Label
                                                        htmlFor={`leg_${index}_rate_type`}
                                                        className="text-xs"
                                                        required
                                                    >
                                                        Rate Type
                                                    </Label>
                                                    <input
                                                        type="hidden"
                                                        name={`route_legs[${index}][rate_semantics]`}
                                                        value={
                                                            leg.rate_semantics
                                                        }
                                                    />
                                                    <select
                                                        id={`leg_${index}_rate_type`}
                                                        name={`route_legs[${index}][freight_rate_type]`}
                                                        className={fieldClass}
                                                        value={
                                                            leg.freight_rate_type
                                                        }
                                                        onChange={(e) =>
                                                            updateLeg(index, {
                                                                freight_rate_type:
                                                                    e.target
                                                                        .value,
                                                            })
                                                        }
                                                        required
                                                    >
                                                        {activeRateOptions.map(
                                                            (opt) => (
                                                                <option
                                                                    key={
                                                                        opt.value
                                                                    }
                                                                    value={
                                                                        opt.value
                                                                    }
                                                                >
                                                                    {opt.label}
                                                                </option>
                                                            ),
                                                        )}
                                                    </select>
                                                </div>

                                                <div className="space-y-1 xl:col-span-2">
                                                    <Label
                                                        htmlFor={`leg_${index}_freight_rate`}
                                                        className="text-xs"
                                                        required
                                                    >
                                                        Rate
                                                    </Label>
                                                    <Input
                                                        id={`leg_${index}_freight_rate`}
                                                        name={`route_legs[${index}][freight_rate]`}
                                                        type="number"
                                                        min="0"
                                                        step="0.01"
                                                        className="h-9"
                                                        value={leg.freight_rate}
                                                        onChange={(e) =>
                                                            updateLeg(index, {
                                                                freight_rate:
                                                                    e.target
                                                                        .value,
                                                            })
                                                        }
                                                        required
                                                    />
                                                    <InputError
                                                        message={
                                                            errors[
                                                                `route_legs.${index}.freight_rate`
                                                            ]
                                                        }
                                                    />
                                                </div>

                                                <div className="space-y-1 xl:col-span-2">
                                                    <Label className="text-xs">
                                                        Leg Freight
                                                    </Label>
                                                    <span className="flex h-9 items-center font-semibold text-slate-800 tabular-nums">
                                                        {formatAmount(
                                                            legFreight,
                                                        )}
                                                    </span>
                                                </div>
                                            </>
                                        ) : null}

                                        <div className="space-y-1 xl:col-span-2">
                                            <Label className="text-xs">
                                                Goods Value
                                            </Label>
                                            <Input
                                                name={`route_legs[${index}][goods_value]`}
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                className="h-9"
                                                value={leg.goods_value}
                                                onChange={(e) =>
                                                    updateLeg(index, {
                                                        goods_value:
                                                            e.target.value,
                                                    })
                                                }
                                            />
                                        </div>

                                        <div className="space-y-1 xl:col-span-3">
                                            <Label className="text-xs">
                                                Goods Description (optional)
                                            </Label>
                                            <Input
                                                name={`route_legs[${index}][goods_description]`}
                                                className="h-9"
                                                value={leg.goods_description}
                                                onChange={(e) =>
                                                    updateLeg(index, {
                                                        goods_description:
                                                            e.target.value,
                                                    })
                                                }
                                            />
                                        </div>
                                    </div>

                                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                        <div className="space-y-1">
                                            <Label className="text-xs">
                                                Leg Distance (KM)
                                            </Label>
                                            <Input
                                                name={`route_legs[${index}][distance_km]`}
                                                type="number"
                                                min="0"
                                                step="0.1"
                                                className="h-9"
                                                placeholder="0.0"
                                                value={leg.distance_km}
                                                onChange={(e) =>
                                                    updateLeg(index, {
                                                        distance_km:
                                                            e.target.value,
                                                    })
                                                }
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs">
                                                Leg Mileage (KM/LTR)
                                            </Label>
                                            <Input
                                                name={`route_legs[${index}][expected_mileage_km_per_liter]`}
                                                type="number"
                                                min="0"
                                                max="50"
                                                step="0.01"
                                                className="h-9"
                                                placeholder="Optional"
                                                value={
                                                    leg.expected_mileage_km_per_liter
                                                }
                                                onChange={(e) =>
                                                    updateLeg(index, {
                                                        expected_mileage_km_per_liter:
                                                            e.target.value,
                                                    })
                                                }
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs">
                                                E-Way Bill No.
                                            </Label>
                                            <Input
                                                name={`route_legs[${index}][ewaybill_no]`}
                                                className="h-9"
                                                value={leg.ewaybill_no}
                                                onChange={(e) =>
                                                    updateLeg(index, {
                                                        ewaybill_no:
                                                            e.target.value,
                                                    })
                                                }
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label
                                                className="text-xs"
                                                required={
                                                    leg.ewaybill_no.trim() !==
                                                    ''
                                                }
                                            >
                                                EWB Valid Until
                                            </Label>
                                            <Input
                                                name={`route_legs[${index}][ewaybill_expiry]`}
                                                type="date"
                                                required={
                                                    leg.ewaybill_no.trim() !==
                                                    ''
                                                }
                                                className="h-9"
                                                value={leg.ewaybill_expiry}
                                                onChange={(e) =>
                                                    updateLeg(index, {
                                                        ewaybill_expiry:
                                                            e.target.value,
                                                    })
                                                }
                                            />
                                            <InputError
                                                message={
                                                    errors[
                                                        `route_legs.${index}.ewaybill_expiry`
                                                    ]
                                                }
                                            />
                                        </div>
                                    </div>
                                </>
                            ) : (
                                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                    <div className="space-y-1">
                                        <Label className="text-xs">
                                            Deadhead Distance (KM)
                                        </Label>
                                        <Input
                                            name={`route_legs[${index}][distance_km]`}
                                            type="number"
                                            min="0"
                                            step="0.1"
                                            className="h-9 bg-white"
                                            placeholder="0.0"
                                            value={leg.distance_km}
                                            onChange={(e) =>
                                                updateLeg(index, {
                                                    distance_km: e.target.value,
                                                })
                                            }
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-xs">
                                            Expected Mileage (KM/LTR)
                                        </Label>
                                        <Input
                                            name={`route_legs[${index}][expected_mileage_km_per_liter]`}
                                            type="number"
                                            min="0"
                                            max="50"
                                            step="0.01"
                                            className="h-9 bg-white"
                                            placeholder="Optional"
                                            value={
                                                leg.expected_mileage_km_per_liter
                                            }
                                            onChange={(e) =>
                                                updateLeg(index, {
                                                    expected_mileage_km_per_liter:
                                                        e.target.value,
                                                })
                                            }
                                        />
                                    </div>
                                    <div className="flex items-end pb-1.5 text-xs text-muted-foreground sm:col-span-2">
                                        Empty return deadhead — 0.000 MT cargo,
                                        0.00 customer freight.
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* Additional Charges */}
            <LrfInnerPanel
                title="Additional charges"
                action={
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                            onChangeCharges([
                                ...charges,
                                { description: '', amount: '' },
                            ])
                        }
                    >
                        Add charge
                    </Button>
                }
            >
                {charges.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        No additional charges added yet.
                    </p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[420px] text-left text-sm">
                            <thead className="text-muted-foreground">
                                <tr className="border-b border-border">
                                    <th className="px-2 py-2 font-medium">
                                        Description *
                                    </th>
                                    <th className="px-2 py-2 font-medium">
                                        Amount *
                                    </th>
                                    <th className="px-2 py-2 font-medium">
                                        Remove
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {charges.map((row, idx) => (
                                    <tr
                                        key={idx}
                                        className="border-b border-border/70"
                                    >
                                        <td className="px-2 py-2">
                                            <Input
                                                name={`additional_charges[${idx}][description]`}
                                                className="h-9"
                                                value={row.description}
                                                onChange={(e) =>
                                                    onChangeCharges(
                                                        charges.map((c, i) =>
                                                            i === idx
                                                                ? {
                                                                      ...c,
                                                                      description:
                                                                          e
                                                                              .target
                                                                              .value,
                                                                  }
                                                                : c,
                                                        ),
                                                    )
                                                }
                                                required
                                            />
                                        </td>
                                        <td className="px-2 py-2">
                                            <Input
                                                name={`additional_charges[${idx}][amount]`}
                                                type="number"
                                                min="0.01"
                                                step="0.01"
                                                className="h-9"
                                                value={row.amount}
                                                onChange={(e) =>
                                                    onChangeCharges(
                                                        charges.map((c, i) =>
                                                            i === idx
                                                                ? {
                                                                      ...c,
                                                                      amount: e
                                                                          .target
                                                                          .value,
                                                                  }
                                                                : c,
                                                        ),
                                                    )
                                                }
                                                required
                                            />
                                        </td>
                                        <td className="px-2 py-2">
                                            <Button
                                                type="button"
                                                variant="destructive"
                                                size="sm"
                                                onClick={() =>
                                                    onChangeCharges(
                                                        charges.filter(
                                                            (_, i) => i !== idx,
                                                        ),
                                                    )
                                                }
                                            >
                                                <Trash2 className="size-3.5" />
                                            </Button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </LrfInnerPanel>

            <LrfSummaryMetrics
                className={
                    mayViewFreight ? 'lrf-summary-metrics--4' : undefined
                }
                items={[
                    {
                        name: 'Route Legs',
                        value: `${summary.legCount} (${summary.loadedCount} loaded)`,
                    },
                    {
                        name: 'Charged Weight',
                        value: formatWeightMt(summary.totalChargedMt),
                    },
                    {
                        name: 'Leg Distance',
                        value: `${formatQuantity(summary.totalDistanceKm)} KM`,
                    },
                    ...(mayViewFreight
                        ? [
                              {
                                  name: 'Total Amount',
                                  value: formatAmount(
                                      summary.totalFreight + additionalTotal,
                                  ),
                                  hero: true,
                              },
                          ]
                        : []),
                ]}
            />
        </div>
    );
}
