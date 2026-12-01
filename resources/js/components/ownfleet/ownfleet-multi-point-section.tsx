import {
    AlertTriangle,
    CheckCircle2,
    FileText,
    Plus,
    Trash2,
} from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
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
import { formatAmount, formatWeightMt } from '@/lib/display-format';
import {
    FREIGHT_RATE_TYPE_OPTIONS,
    freightRateTypeLabel,
} from '@/lib/freight-rate-type-options';
import { formatFixed, mtToKg, parseNumeric } from '@/lib/operational-weight';
import {
    computeMultiPointBalance,
    emptyMultiPointAllocation,
    emptyMultiPointDrop,
    emptyMultiPointPickup,
    renumberMultiPointCodes,
    syncAllocationGoods,
    type MultiPointAllocationDraft,
    type MultiPointDropDraft,
    type MultiPointPickupDraft,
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
    pickups: MultiPointPickupDraft[];
    drops: MultiPointDropDraft[];
    onChangePickupsAndDrops: (
        pickups: MultiPointPickupDraft[],
        drops: MultiPointDropDraft[],
    ) => void;
    charges: ChargeRow[];
    onChangeCharges: (next: ChargeRow[]) => void;
    stations: NamedOption[];
    consignors: PartyOption[];
    consignees: PartyOption[];
    goodsTypes: NamedOption[];
    packageTypes: NamedOption[];
    rateTypeOptions: RateOption[];
    defaultPickupDate: string;
    billingCustomerName?: string | null;
    siblingBilties?: Array<{
        id: string;
        lr_number: string;
        trip_pickup_code?: string | null;
        trip_drop_code?: string | null;
    }>;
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

function AllocationPickupSelect({
    id,
    value,
    onValueChange,
    choices,
}: {
    id: string;
    value: string;
    onValueChange: (pickupIndex: string) => void;
    choices: Array<{ key: string; index: number; label: string }>;
}) {
    const ref = useRef<HTMLSelectElement>(null);
    const hasSelection = choices.some(
        (choice) => String(choice.index) === value,
    );
    const selected = hasSelection ? value : '';

    useLayoutEffect(() => {
        const el = ref.current;
        if (!el || selected === '' || el.value === selected) {
            return;
        }

        // Option values are pickup indexes, which stay stable across the
        // create and edit pages. The browser still restores a stale value
        // onto this select id after React commits, which clears a required
        // field even though the allocation is already bound.
        el.value = selected;
    }, [choices, selected]);

    return (
        <select
            ref={ref}
            id={id}
            className={`${fieldClass} bg-white`}
            value={selected}
            data-expected-pickup={selected}
            autoComplete="off"
            onChange={(event) => onValueChange(event.target.value)}
            required
        >
            {selected === '' ? <option value="">Select Pickup</option> : null}
            {choices.map((choice) => (
                <option key={choice.key} value={String(choice.index)}>
                    {choice.label}
                </option>
            ))}
        </select>
    );
}

export function OwnFleetMultiPointSection({
    pickups,
    drops,
    onChangePickupsAndDrops,
    charges,
    onChangeCharges,
    stations,
    consignors,
    consignees,
    goodsTypes,
    packageTypes,
    rateTypeOptions,
    defaultPickupDate,
    billingCustomerName = null,
    siblingBilties = [],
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

    const sectionRef = useRef<HTMLDivElement>(null);
    const balance = computeMultiPointBalance(
        pickups,
        drops,
        stations,
        consignors,
        consignees,
    );

    useLayoutEffect(() => {
        const form = sectionRef.current?.closest('form');
        if (!form) {
            return;
        }

        const syncPickupSelects = (event: Event): void => {
            const target = event.target;
            form.querySelectorAll<HTMLSelectElement>(
                'select[data-expected-pickup]',
            ).forEach((el) => {
                if (target instanceof Node && el.contains(target)) {
                    return;
                }
                const expected = el.dataset.expectedPickup ?? '';
                if (expected !== '' && el.value !== expected) {
                    el.value = expected;
                }
            });
        };

        form.addEventListener('pointerdown', syncPickupSelects, true);

        return () => {
            form.removeEventListener('pointerdown', syncPickupSelects, true);
        };
    }, []);

    const pickupIndexMap = new Map<string, number>();
    pickups.forEach((p, idx) => pickupIndexMap.set(p._key, idx));

    useLayoutEffect(() => {
        const pickupKeys = new Set(pickups.map((pickup) => pickup._key));
        let changed = false;
        const nextDrops = drops.map((drop) => {
            const taken = new Set(
                drop.allocations
                    .map((alloc) => alloc.pickup_key)
                    .filter((key) => pickupKeys.has(key)),
            );
            let dropChanged = false;
            const allocations = drop.allocations.map((alloc) => {
                if (pickupKeys.has(alloc.pickup_key)) {
                    return alloc;
                }
                const fallback =
                    pickups.find((pickup) => !taken.has(pickup._key)) ??
                    pickups[0];
                if (!fallback) {
                    return alloc;
                }
                taken.add(fallback._key);
                dropChanged = true;
                changed = true;

                return { ...alloc, pickup_key: fallback._key };
            });

            return dropChanged ? { ...drop, allocations } : drop;
        });
        if (changed) {
            onChangePickupsAndDrops(pickups, nextDrops);
        }
    }, [drops, onChangePickupsAndDrops, pickups]);

    const firstPickupStationId = pickups[0]?.station_id ?? '';
    const firstDropStationId = drops[0]?.station_id ?? '';

    const stationName = (id: string) =>
        stations.find((s) => s.id === id)?.name || 'Select';

    const updatePickup = (
        index: number,
        patch: Partial<MultiPointPickupDraft>,
    ) => {
        const nextPickups = pickups.map((p, i) =>
            i === index ? { ...p, ...patch } : p,
        );
        onChangePickupsAndDrops(nextPickups, drops);
    };

    const addPickup = () => {
        const lastDate =
            pickups[pickups.length - 1]?.pickup_date || defaultPickupDate;
        const added = emptyMultiPointPickup(lastDate, pickups.length);
        const renumbered = renumberMultiPointCodes([...pickups, added], drops);
        onChangePickupsAndDrops(renumbered.pickups, renumbered.drops);
    };

    const removePickup = (index: number) => {
        if (pickups.length <= 1) {
            return;
        }
        const removedKey = pickups[index]._key;
        const nextPickups = pickups.filter((_, i) => i !== index);
        const fallbackKey = nextPickups[0]?._key ?? '';
        const nextDrops = drops.map((d) => {
            const filteredAllocs = d.allocations.filter(
                (a) => a.pickup_key !== removedKey,
            );
            return {
                ...d,
                allocations:
                    filteredAllocs.length > 0
                        ? filteredAllocs
                        : [
                              emptyMultiPointAllocation({
                                  pickup_key: fallbackKey,
                              }),
                          ],
            };
        });
        const renumbered = renumberMultiPointCodes(nextPickups, nextDrops);
        onChangePickupsAndDrops(renumbered.pickups, renumbered.drops);
    };

    const updateDrop = (
        dropIndex: number,
        patch: Partial<MultiPointDropDraft>,
    ) => {
        onChangePickupsAndDrops(
            pickups,
            drops.map((d, i) => (i === dropIndex ? { ...d, ...patch } : d)),
        );
    };

    const addDrop = () => {
        const unallocatedPickup =
            pickups.find((p) => {
                const bal = balance.perPickup.find(
                    (b) => b.pickup_key === p._key,
                );
                return bal && bal.remainingMt > 0.0005;
            }) ?? pickups[0];
        const added = emptyMultiPointDrop(
            drops.length,
            unallocatedPickup?._key ?? '',
        );
        const renumbered = renumberMultiPointCodes(pickups, [...drops, added]);
        onChangePickupsAndDrops(renumbered.pickups, renumbered.drops);
    };

    const removeDrop = (dropIndex: number) => {
        if (drops.length <= 1) {
            return;
        }
        const nextDrops = drops.filter((_, i) => i !== dropIndex);
        const renumbered = renumberMultiPointCodes(pickups, nextDrops);
        onChangePickupsAndDrops(renumbered.pickups, renumbered.drops);
    };

    const addAllocation = (dropIndex: number) => {
        const drop = drops[dropIndex];
        const usedKeys = new Set(drop.allocations.map((a) => a.pickup_key));
        const candidate =
            pickups.find((p) => !usedKeys.has(p._key)) ?? pickups[0];
        const nextAlloc = emptyMultiPointAllocation({
            pickup_key: candidate?._key ?? '',
            goods_type_id: candidate?.goods_type_id ?? '',
            goods_description: candidate?.goods_description ?? '',
        });
        updateDrop(dropIndex, {
            allocations: [...drop.allocations, nextAlloc],
        });
    };

    const removeAllocation = (dropIndex: number, allocIndex: number) => {
        const drop = drops[dropIndex];
        if (drop.allocations.length <= 1) {
            return;
        }
        updateDrop(dropIndex, {
            allocations: drop.allocations.filter((_, i) => i !== allocIndex),
        });
    };

    const updateAllocation = (
        dropIndex: number,
        allocIndex: number,
        patch: Partial<MultiPointAllocationDraft>,
        source?: BiltyGoodsFieldSource,
    ) => {
        const drop = drops[dropIndex];
        const nextAllocs = drop.allocations.map((alloc, i) => {
            if (i !== allocIndex) {
                return alloc;
            }
            const nextPatch = { ...patch };
            if (
                patch.pickup_key !== undefined &&
                patch.pickup_key !== alloc.pickup_key
            ) {
                const targetPickup = pickups.find(
                    (p) => p._key === patch.pickup_key,
                );
                if (targetPickup) {
                    if (!alloc.goods_type_id && targetPickup.goods_type_id) {
                        nextPatch.goods_type_id = targetPickup.goods_type_id;
                    }
                    if (
                        !alloc.goods_description &&
                        targetPickup.goods_description
                    ) {
                        nextPatch.goods_description =
                            targetPickup.goods_description;
                    }
                }
            }
            return source
                ? syncAllocationGoods(alloc, nextPatch, source)
                : { ...alloc, ...nextPatch };
        });
        updateDrop(dropIndex, { allocations: nextAllocs });
    };

    const availablePickupOptionsForAllocation = (
        drop: MultiPointDropDraft,
        currentAlloc: MultiPointAllocationDraft,
    ) => {
        const selectedElsewhere = new Set(
            drop.allocations
                .filter((a) => a._key !== currentAlloc._key && a.pickup_key)
                .map((a) => a.pickup_key),
        );
        return pickups
            .filter(
                (p) =>
                    !selectedElsewhere.has(p._key) ||
                    p._key === currentAlloc.pickup_key,
            )
            .map((p) => {
                const pBal = balance.perPickup.find(
                    (b) => b.pickup_key === p._key,
                );
                const rem = pBal ? pBal.remainingMt : 0;
                return {
                    key: p._key,
                    index: pickupIndexMap.get(p._key) ?? 0,
                    code: p.pickup_code,
                    label: `${p.pickup_code} · ${stationName(p.station_id)} · ${formatFixed(parseNumeric(p.weight) ?? 0, 3)} MT (Rem ${formatFixed(rem, 3)} MT)`,
                };
            });
    };

    return (
        <div
            ref={sectionRef}
            className="space-y-3"
            data-testid="ownfleet-multi-point-section"
        >
            <input type="hidden" name="multi_point_mode" value="builder" />
            <input
                type="hidden"
                name="from_station_id"
                value={firstPickupStationId}
            />
            <input
                type="hidden"
                name="to_station_id"
                value={firstDropStationId}
            />
            <input
                type="hidden"
                name="consignor_party_id"
                value={pickups[0]?.consignor_party_id ?? ''}
            />
            <input
                type="hidden"
                name="consignee_party_id"
                value={drops[0]?.consignee_party_id ?? ''}
            />

            {/* Single Billing Customer Notice + Live Cargo Balance Bar */}
            <div
                className={cn(
                    'flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs',
                    balance.isBalanced
                        ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950'
                        : balance.remainingMt < -0.0005
                          ? 'border-red-300 bg-red-50/70 text-red-950'
                          : 'border-amber-300 bg-amber-50/70 text-amber-950',
                )}
                data-testid="mp-balance-bar"
            >
                <div className="flex flex-wrap items-center gap-3">
                    <span className="font-semibold">
                        {billingCustomerName
                            ? `Billing Customer: ${billingCustomerName} · `
                            : 'Single Billing Customer per Trip · '}
                        Generates {balance.generatedBilties.length} connected
                        Bilt
                        {balance.generatedBilties.length === 1 ? 'y' : 'ies'}
                        {siblingBilties.length > 1
                            ? ` (${siblingBilties.map((b) => b.lr_number).join(', ')})`
                            : ''}
                    </span>
                    <span className="tabular-nums">
                        Total Pickup:{' '}
                        <strong>
                            {formatFixed(balance.totalPickupMt, 3)} MT
                        </strong>
                    </span>
                    <span className="tabular-nums">
                        Allocated:{' '}
                        <strong>
                            {formatFixed(balance.totalAllocatedMt, 3)} MT
                        </strong>
                    </span>
                    <span className="tabular-nums">
                        Remaining:{' '}
                        <strong>
                            {formatFixed(balance.remainingMt, 3)} MT
                        </strong>
                    </span>
                </div>

                {balance.isBalanced ? (
                    <Badge className="gap-1 bg-emerald-700 text-[11px] text-white">
                        <CheckCircle2 className="size-3" aria-hidden />
                        Weight Balanced
                    </Badge>
                ) : (
                    <Badge
                        variant="outline"
                        className={cn(
                            'gap-1 text-[11px]',
                            balance.remainingMt < -0.0005
                                ? 'border-red-400 bg-white text-red-800'
                                : 'border-amber-400 bg-white text-amber-900',
                        )}
                    >
                        <AlertTriangle className="size-3" aria-hidden />
                        {balance.remainingMt < -0.0005
                            ? 'Over-allocated'
                            : 'Total pickup weight must equal total delivery weight'}
                    </Badge>
                )}
            </div>

            <InputError
                message={errors.multi_point_pickups ?? errors.multi_point_drops}
            />

            {/* Pickups Panel */}
            <LrfInnerPanel
                title={`Pickups (${pickups.length})`}
                action={
                    <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={addPickup}
                        data-testid="mp-add-pickup"
                    >
                        <Plus className="mr-1 size-3.5" aria-hidden />
                        Add Pickup
                    </Button>
                }
            >
                <div className="space-y-3">
                    {pickups.map((pickup, pIdx) => {
                        const pBal = balance.perPickup[pIdx];
                        return (
                            <div
                                key={pickup._key}
                                data-testid={`mp-pickup-${pIdx}`}
                                className="space-y-2.5 rounded-lg border border-border bg-white p-3"
                            >
                                <input
                                    type="hidden"
                                    name={`multi_point_pickups[${pIdx}][pickup_code]`}
                                    value={pickup.pickup_code}
                                />
                                <input
                                    type="hidden"
                                    name={`multi_point_pickups[${pIdx}][weight]`}
                                    value={mtToKg(pickup.weight)}
                                />

                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Badge className="bg-slate-800 text-[11px] text-white">
                                            {pickup.pickup_code}
                                        </Badge>
                                        <span className="text-xs font-medium text-slate-700">
                                            {stationName(pickup.station_id)}
                                        </span>
                                        {pBal ? (
                                            <Badge
                                                variant="outline"
                                                className={cn(
                                                    'text-[11px] tabular-nums',
                                                    pBal.isBalanced
                                                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                                        : pBal.isOverAllocated
                                                          ? 'border-red-300 bg-red-50 text-red-800'
                                                          : 'border-amber-300 bg-amber-50 text-amber-900',
                                                )}
                                            >
                                                Remaining:{' '}
                                                {formatFixed(
                                                    pBal.remainingMt,
                                                    3,
                                                )}{' '}
                                                MT
                                            </Badge>
                                        ) : null}
                                    </div>
                                    {pickups.length > 1 ? (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="destructive"
                                            className="h-7 gap-1 px-2 text-xs"
                                            onClick={() => removePickup(pIdx)}
                                        >
                                            <Trash2
                                                className="size-3"
                                                aria-hidden
                                            />
                                            Remove
                                        </Button>
                                    ) : null}
                                </div>

                                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                                    <div className="space-y-1">
                                        <div className="flex items-center justify-between gap-1">
                                            <Label
                                                htmlFor={`mp_pickup_${pIdx}_station`}
                                                className="text-xs"
                                                required
                                            >
                                                Pickup Station
                                            </Label>
                                            {canQuickCreateStations &&
                                            onQuickCreateStation ? (
                                                <button
                                                    type="button"
                                                    className="text-[11px] font-medium text-[#2D8CFF] hover:underline"
                                                    onClick={() =>
                                                        onQuickCreateStation(
                                                            (stationId) =>
                                                                updatePickup(
                                                                    pIdx,
                                                                    {
                                                                        station_id:
                                                                            stationId,
                                                                    },
                                                                ),
                                                        )
                                                    }
                                                >
                                                    + Add
                                                </button>
                                            ) : null}
                                        </div>
                                        <select
                                            id={`mp_pickup_${pIdx}_station`}
                                            name={`multi_point_pickups[${pIdx}][station_id]`}
                                            className={fieldClass}
                                            value={pickup.station_id}
                                            onChange={(e) =>
                                                updatePickup(pIdx, {
                                                    station_id: e.target.value,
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
                                        <InputError
                                            message={
                                                errors[
                                                    `multi_point_pickups.${pIdx}.station_id`
                                                ]
                                            }
                                        />
                                    </div>

                                    <div className="space-y-1">
                                        <SearchablePartySelect
                                            id={`mp_pickup_${pIdx}_consignor`}
                                            name={`multi_point_pickups[${pIdx}][consignor_party_id]`}
                                            label="Consignor (optional)"
                                            options={consignors}
                                            searchUrl={partiesOptionsUrl}
                                            role="consignor"
                                            createStoreUrl={partiesStoreUrl}
                                            createHref={partiesCreateUrl}
                                            createLabel="Add"
                                            createRole="consignor"
                                            value={pickup.consignor_party_id}
                                            onValueChange={(val) =>
                                                updatePickup(pIdx, {
                                                    consignor_party_id: val,
                                                })
                                            }
                                            emptyMessage="Search consignor…"
                                        />
                                    </div>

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
                                                                updatePickup(
                                                                    pIdx,
                                                                    {
                                                                        goods_type_id:
                                                                            itemId,
                                                                    },
                                                                ),
                                                        )
                                                    }
                                                >
                                                    + Add
                                                </button>
                                            ) : null}
                                        </div>
                                        <select
                                            name={`multi_point_pickups[${pIdx}][goods_type_id]`}
                                            className={fieldClass}
                                            value={pickup.goods_type_id}
                                            onChange={(e) =>
                                                updatePickup(pIdx, {
                                                    goods_type_id:
                                                        e.target.value,
                                                })
                                            }
                                        >
                                            <option value="">Select</option>
                                            {goodsTypes.map((g) => (
                                                <option key={g.id} value={g.id}>
                                                    {g.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="space-y-1">
                                        <Label className="text-xs">
                                            Cargo Description
                                        </Label>
                                        <Input
                                            name={`multi_point_pickups[${pIdx}][goods_description]`}
                                            className="h-9"
                                            placeholder="Optional goods info"
                                            value={pickup.goods_description}
                                            onChange={(e) =>
                                                updatePickup(pIdx, {
                                                    goods_description:
                                                        e.target.value,
                                                })
                                            }
                                        />
                                    </div>

                                    <div className="space-y-1">
                                        <Label
                                            htmlFor={`mp_pickup_${pIdx}_weight`}
                                            className="text-xs"
                                            required
                                        >
                                            Pickup Weight (MT)
                                        </Label>
                                        <Input
                                            id={`mp_pickup_${pIdx}_weight`}
                                            type="number"
                                            min="0.001"
                                            step="0.001"
                                            required
                                            className="h-9"
                                            value={pickup.weight}
                                            onChange={(e) =>
                                                updatePickup(pIdx, {
                                                    weight: e.target.value,
                                                })
                                            }
                                        />
                                        <InputError
                                            message={
                                                errors[
                                                    `multi_point_pickups.${pIdx}.weight`
                                                ]
                                            }
                                        />
                                    </div>

                                    <div className="space-y-1">
                                        <Label
                                            htmlFor={`mp_pickup_${pIdx}_date`}
                                            className="text-xs"
                                            required
                                        >
                                            Pickup Date
                                        </Label>
                                        <Input
                                            id={`mp_pickup_${pIdx}_date`}
                                            name={`multi_point_pickups[${pIdx}][pickup_date]`}
                                            type="date"
                                            min={
                                                pIdx > 0
                                                    ? pickups[pIdx - 1]
                                                          .pickup_date ||
                                                      undefined
                                                    : undefined
                                            }
                                            required
                                            className="h-9"
                                            value={pickup.pickup_date}
                                            onChange={(e) =>
                                                updatePickup(pIdx, {
                                                    pickup_date: e.target.value,
                                                })
                                            }
                                        />
                                        <InputError
                                            message={
                                                errors[
                                                    `multi_point_pickups.${pIdx}.pickup_date`
                                                ]
                                            }
                                        />
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </LrfInnerPanel>

            {/* Deliveries & Freight Allocations Panel */}
            <LrfInnerPanel
                title={`Deliveries & Freight Allocations (${drops.length})`}
                action={
                    <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={addDrop}
                        data-testid="mp-add-drop"
                    >
                        <Plus className="mr-1 size-3.5" aria-hidden />
                        Add Delivery
                    </Button>
                }
            >
                <div className="space-y-3">
                    {drops.map((drop, dIdx) => {
                        const dTotal = balance.dropTotals[dIdx];
                        return (
                            <div
                                key={drop._key}
                                data-testid={`mp-drop-${dIdx}`}
                                className="space-y-3 rounded-lg border border-emerald-200/80 bg-white p-3"
                            >
                                <input
                                    type="hidden"
                                    name={`multi_point_drops[${dIdx}][drop_code]`}
                                    value={drop.drop_code}
                                />

                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Badge className="bg-emerald-700 text-[11px] text-white">
                                            {drop.drop_code}
                                        </Badge>
                                        <span className="text-xs font-medium text-slate-700">
                                            {stationName(drop.station_id)}
                                        </span>
                                        {dTotal ? (
                                            <span className="text-xs text-muted-foreground tabular-nums">
                                                Drop Total:{' '}
                                                <strong>
                                                    {formatFixed(
                                                        dTotal.weightMt,
                                                        3,
                                                    )}{' '}
                                                    MT
                                                </strong>
                                                {mayViewFreight
                                                    ? ` · Freight ${formatAmount(dTotal.freight)}`
                                                    : ''}
                                            </span>
                                        ) : null}
                                    </div>

                                    <div className="flex items-center gap-2">
                                        {drop.allocations.length <
                                        pickups.length ? (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                className="h-7 gap-1 text-xs"
                                                onClick={() =>
                                                    addAllocation(dIdx)
                                                }
                                                data-testid={`mp-drop-${dIdx}-add-alloc`}
                                            >
                                                <Plus
                                                    className="size-3"
                                                    aria-hidden
                                                />
                                                Allocate from Pickup
                                            </Button>
                                        ) : null}
                                        {drops.length > 1 ? (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="destructive"
                                                className="h-7 gap-1 px-2 text-xs"
                                                onClick={() => removeDrop(dIdx)}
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

                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="space-y-1">
                                        <div className="flex items-center justify-between gap-1">
                                            <Label
                                                htmlFor={`mp_drop_${dIdx}_station`}
                                                className="text-xs"
                                                required
                                            >
                                                Delivery Station
                                            </Label>
                                            {canQuickCreateStations &&
                                            onQuickCreateStation ? (
                                                <button
                                                    type="button"
                                                    className="text-[11px] font-medium text-[#2D8CFF] hover:underline"
                                                    onClick={() =>
                                                        onQuickCreateStation(
                                                            (stationId) =>
                                                                updateDrop(
                                                                    dIdx,
                                                                    {
                                                                        station_id:
                                                                            stationId,
                                                                    },
                                                                ),
                                                        )
                                                    }
                                                >
                                                    + Add
                                                </button>
                                            ) : null}
                                        </div>
                                        <select
                                            id={`mp_drop_${dIdx}_station`}
                                            name={`multi_point_drops[${dIdx}][station_id]`}
                                            className={fieldClass}
                                            value={drop.station_id}
                                            onChange={(e) =>
                                                updateDrop(dIdx, {
                                                    station_id: e.target.value,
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
                                        <InputError
                                            message={
                                                errors[
                                                    `multi_point_drops.${dIdx}.station_id`
                                                ]
                                            }
                                        />
                                    </div>

                                    <div className="space-y-1">
                                        <SearchablePartySelect
                                            id={`mp_drop_${dIdx}_consignee`}
                                            name={`multi_point_drops[${dIdx}][consignee_party_id]`}
                                            label="Consignee (optional)"
                                            options={consignees}
                                            searchUrl={partiesOptionsUrl}
                                            role="consignee"
                                            createStoreUrl={partiesStoreUrl}
                                            createHref={partiesCreateUrl}
                                            createLabel="Add"
                                            createRole="consignee"
                                            value={drop.consignee_party_id}
                                            onValueChange={(val) =>
                                                updateDrop(dIdx, {
                                                    consignee_party_id: val,
                                                })
                                            }
                                            emptyMessage="Search consignee…"
                                        />
                                    </div>
                                </div>

                                {/* Allocations Table / Cards */}
                                <div className="space-y-2">
                                    {drop.allocations.map((alloc, aIdx) => {
                                        const resolvedPickupIdx =
                                            pickupIndexMap.get(
                                                alloc.pickup_key,
                                            ) ?? 0;
                                        const resolvedPickup =
                                            pickups[resolvedPickupIdx];
                                        const pickupChoices =
                                            availablePickupOptionsForAllocation(
                                                drop,
                                                alloc,
                                            );
                                        const freightPreview =
                                            computeFreightPreview(alloc);

                                        return (
                                            <div
                                                key={alloc._key}
                                                data-testid={`mp-alloc-${dIdx}-${aIdx}`}
                                                className="space-y-2.5 rounded-md border border-slate-200 bg-slate-50/60 p-2.5"
                                            >
                                                <input
                                                    type="hidden"
                                                    name={`multi_point_drops[${dIdx}][allocations][${aIdx}][pickup_index]`}
                                                    value={String(
                                                        resolvedPickupIdx,
                                                    )}
                                                />
                                                <input
                                                    type="hidden"
                                                    name={`multi_point_drops[${dIdx}][allocations][${aIdx}][pickup_code]`}
                                                    value={
                                                        resolvedPickup?.pickup_code ??
                                                        ''
                                                    }
                                                />
                                                <input
                                                    type="hidden"
                                                    name={`multi_point_drops[${dIdx}][allocations][${aIdx}][goods_type_id]`}
                                                    value={
                                                        alloc.goods_type_id ||
                                                        resolvedPickup?.goods_type_id ||
                                                        ''
                                                    }
                                                />

                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <span className="text-xs font-semibold text-slate-700">
                                                        Allocation #{aIdx + 1}
                                                        {alloc.lr_number
                                                            ? ` · Bilty ${alloc.lr_number}`
                                                            : ''}
                                                    </span>
                                                    {drop.allocations.length >
                                                    1 ? (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="ghost"
                                                            className="h-6 gap-1 px-2 text-xs text-red-700 hover:bg-red-50"
                                                            onClick={() =>
                                                                removeAllocation(
                                                                    dIdx,
                                                                    aIdx,
                                                                )
                                                            }
                                                        >
                                                            <Trash2 className="size-3" />
                                                            Remove
                                                        </Button>
                                                    ) : null}
                                                </div>

                                                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                                                    <div className="space-y-1 lg:col-span-2">
                                                        <Label
                                                            htmlFor={`mp_alloc_${dIdx}_${aIdx}_pickup`}
                                                            className="text-xs"
                                                            required
                                                        >
                                                            From Pickup
                                                        </Label>
                                                        <AllocationPickupSelect
                                                            id={`mp_alloc_${dIdx}_${aIdx}_pickup`}
                                                            value={
                                                                pickupIndexMap.has(
                                                                    alloc.pickup_key,
                                                                )
                                                                    ? String(
                                                                          pickupIndexMap.get(
                                                                              alloc.pickup_key,
                                                                          ),
                                                                      )
                                                                    : ''
                                                            }
                                                            choices={
                                                                pickupChoices
                                                            }
                                                            onValueChange={(
                                                                pickupIndex,
                                                            ) => {
                                                                const pickup =
                                                                    pickups[
                                                                        Number(
                                                                            pickupIndex,
                                                                        )
                                                                    ];
                                                                if (!pickup) {
                                                                    return;
                                                                }
                                                                updateAllocation(
                                                                    dIdx,
                                                                    aIdx,
                                                                    {
                                                                        pickup_key:
                                                                            pickup._key,
                                                                    },
                                                                );
                                                            }}
                                                        />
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
                                                                            (
                                                                                itemId,
                                                                            ) =>
                                                                                updateAllocation(
                                                                                    dIdx,
                                                                                    aIdx,
                                                                                    {
                                                                                        package_type_id:
                                                                                            itemId,
                                                                                    },
                                                                                ),
                                                                        )
                                                                    }
                                                                >
                                                                    + Add
                                                                </button>
                                                            ) : null}
                                                        </div>
                                                        <select
                                                            name={`multi_point_drops[${dIdx}][allocations][${aIdx}][package_type_id]`}
                                                            className={`${fieldClass} bg-white`}
                                                            value={
                                                                alloc.package_type_id
                                                            }
                                                            onChange={(e) =>
                                                                updateAllocation(
                                                                    dIdx,
                                                                    aIdx,
                                                                    {
                                                                        package_type_id:
                                                                            e
                                                                                .target
                                                                                .value,
                                                                    },
                                                                )
                                                            }
                                                        >
                                                            <option value="">
                                                                Select
                                                            </option>
                                                            {packageTypes.map(
                                                                (pkg) => (
                                                                    <option
                                                                        key={
                                                                            pkg.id
                                                                        }
                                                                        value={
                                                                            pkg.id
                                                                        }
                                                                    >
                                                                        {
                                                                            pkg.name
                                                                        }
                                                                    </option>
                                                                ),
                                                            )}
                                                        </select>
                                                    </div>

                                                    <div className="space-y-1">
                                                        <Label
                                                            className="text-xs"
                                                            required={isUnitsRequired(
                                                                alloc,
                                                            )}
                                                        >
                                                            No. of Units
                                                        </Label>
                                                        <Input
                                                            name={`multi_point_drops[${dIdx}][allocations][${aIdx}][package_count]`}
                                                            type="number"
                                                            min="1"
                                                            step="1"
                                                            required={isUnitsRequired(
                                                                alloc,
                                                            )}
                                                            className="h-9 bg-white"
                                                            value={
                                                                alloc.package_count
                                                            }
                                                            onChange={(e) =>
                                                                updateAllocation(
                                                                    dIdx,
                                                                    aIdx,
                                                                    {
                                                                        package_count:
                                                                            e
                                                                                .target
                                                                                .value,
                                                                    },
                                                                    'package_count',
                                                                )
                                                            }
                                                        />
                                                    </div>

                                                    <div className="space-y-1">
                                                        <Label
                                                            htmlFor={`mp_alloc_${dIdx}_${aIdx}_actual_wt`}
                                                            className="text-xs"
                                                            required
                                                        >
                                                            Actual Wt (MT)
                                                        </Label>
                                                        <input
                                                            type="hidden"
                                                            name={`multi_point_drops[${dIdx}][allocations][${aIdx}][actual_weight]`}
                                                            value={mtToKg(
                                                                alloc.actual_weight,
                                                            )}
                                                        />
                                                        <Input
                                                            id={`mp_alloc_${dIdx}_${aIdx}_actual_wt`}
                                                            type="number"
                                                            min="0.001"
                                                            step="0.001"
                                                            required
                                                            className="h-9 bg-white"
                                                            value={
                                                                alloc.actual_weight
                                                            }
                                                            onChange={(e) =>
                                                                updateAllocation(
                                                                    dIdx,
                                                                    aIdx,
                                                                    {
                                                                        actual_weight:
                                                                            e
                                                                                .target
                                                                                .value,
                                                                    },
                                                                    'actual_weight',
                                                                )
                                                            }
                                                        />
                                                    </div>

                                                    <div className="space-y-1">
                                                        <div className="flex items-center justify-between gap-1">
                                                            <Label
                                                                htmlFor={`mp_alloc_${dIdx}_${aIdx}_charged_wt`}
                                                                className="text-xs"
                                                                required
                                                            >
                                                                Charged Wt (MT)
                                                            </Label>
                                                            {alloc.charged_weight !==
                                                                alloc.actual_weight &&
                                                            alloc.actual_weight !==
                                                                '' ? (
                                                                <button
                                                                    type="button"
                                                                    className="text-[11px] font-medium text-[#2A6FDB] underline"
                                                                    onClick={() =>
                                                                        updateAllocation(
                                                                            dIdx,
                                                                            aIdx,
                                                                            {},
                                                                            'match_actual',
                                                                        )
                                                                    }
                                                                >
                                                                    Match
                                                                </button>
                                                            ) : null}
                                                        </div>
                                                        <input
                                                            type="hidden"
                                                            name={`multi_point_drops[${dIdx}][allocations][${aIdx}][charged_weight]`}
                                                            value={mtToKg(
                                                                alloc.charged_weight,
                                                            )}
                                                        />
                                                        <Input
                                                            id={`mp_alloc_${dIdx}_${aIdx}_charged_wt`}
                                                            type="number"
                                                            min="0.001"
                                                            step="0.001"
                                                            required
                                                            className="h-9 bg-white"
                                                            value={
                                                                alloc.charged_weight
                                                            }
                                                            onChange={(e) =>
                                                                updateAllocation(
                                                                    dIdx,
                                                                    aIdx,
                                                                    {
                                                                        charged_weight:
                                                                            e
                                                                                .target
                                                                                .value,
                                                                    },
                                                                    'charged_weight',
                                                                )
                                                            }
                                                        />
                                                    </div>
                                                </div>

                                                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                                                    {mayViewFreight ? (
                                                        <>
                                                            <div className="space-y-1">
                                                                <Label
                                                                    className="text-xs"
                                                                    required
                                                                >
                                                                    Rate Type
                                                                </Label>
                                                                <input
                                                                    type="hidden"
                                                                    name={`multi_point_drops[${dIdx}][allocations][${aIdx}][rate_semantics]`}
                                                                    value={
                                                                        alloc.rate_semantics
                                                                    }
                                                                />
                                                                <select
                                                                    name={`multi_point_drops[${dIdx}][allocations][${aIdx}][freight_rate_type]`}
                                                                    className={`${fieldClass} bg-white`}
                                                                    value={
                                                                        alloc.freight_rate_type
                                                                    }
                                                                    onChange={(
                                                                        e,
                                                                    ) =>
                                                                        updateAllocation(
                                                                            dIdx,
                                                                            aIdx,
                                                                            {
                                                                                freight_rate_type:
                                                                                    e
                                                                                        .target
                                                                                        .value,
                                                                            },
                                                                        )
                                                                    }
                                                                    required
                                                                >
                                                                    {activeRateOptions.map(
                                                                        (
                                                                            opt,
                                                                        ) => (
                                                                            <option
                                                                                key={
                                                                                    opt.value
                                                                                }
                                                                                value={
                                                                                    opt.value
                                                                                }
                                                                            >
                                                                                {
                                                                                    opt.label
                                                                                }
                                                                            </option>
                                                                        ),
                                                                    )}
                                                                </select>
                                                            </div>

                                                            <div className="space-y-1">
                                                                <Label
                                                                    htmlFor={`mp_alloc_${dIdx}_${aIdx}_rate`}
                                                                    className="text-xs"
                                                                    required
                                                                >
                                                                    Rate
                                                                </Label>
                                                                <Input
                                                                    id={`mp_alloc_${dIdx}_${aIdx}_rate`}
                                                                    name={`multi_point_drops[${dIdx}][allocations][${aIdx}][freight_rate]`}
                                                                    type="number"
                                                                    min="0.01"
                                                                    step="0.01"
                                                                    required
                                                                    className="h-9 bg-white"
                                                                    value={
                                                                        alloc.freight_rate
                                                                    }
                                                                    onChange={(
                                                                        e,
                                                                    ) =>
                                                                        updateAllocation(
                                                                            dIdx,
                                                                            aIdx,
                                                                            {
                                                                                freight_rate:
                                                                                    e
                                                                                        .target
                                                                                        .value,
                                                                            },
                                                                        )
                                                                    }
                                                                />
                                                            </div>

                                                            <div className="space-y-1">
                                                                <Label className="text-xs">
                                                                    Bilty
                                                                    Freight
                                                                </Label>
                                                                <span className="flex h-9 items-center font-semibold text-slate-900 tabular-nums">
                                                                    {formatAmount(
                                                                        freightPreview,
                                                                    )}
                                                                </span>
                                                            </div>
                                                        </>
                                                    ) : null}

                                                    <div className="space-y-1">
                                                        <Label className="text-xs">
                                                            Distance (KM)
                                                        </Label>
                                                        <Input
                                                            name={`multi_point_drops[${dIdx}][allocations][${aIdx}][distance]`}
                                                            type="number"
                                                            min="0"
                                                            step="0.1"
                                                            className="h-9 bg-white"
                                                            placeholder="0.0"
                                                            value={
                                                                alloc.distance
                                                            }
                                                            onChange={(e) =>
                                                                updateAllocation(
                                                                    dIdx,
                                                                    aIdx,
                                                                    {
                                                                        distance:
                                                                            e
                                                                                .target
                                                                                .value,
                                                                    },
                                                                )
                                                            }
                                                        />
                                                    </div>

                                                    <div className="space-y-1">
                                                        <Label className="text-xs">
                                                            EWB No.
                                                        </Label>
                                                        <Input
                                                            name={`multi_point_drops[${dIdx}][allocations][${aIdx}][ewb_number]`}
                                                            className="h-9 bg-white"
                                                            value={
                                                                alloc.ewb_number
                                                            }
                                                            onChange={(e) =>
                                                                updateAllocation(
                                                                    dIdx,
                                                                    aIdx,
                                                                    {
                                                                        ewb_number:
                                                                            e
                                                                                .target
                                                                                .value,
                                                                    },
                                                                )
                                                            }
                                                        />
                                                    </div>

                                                    <div className="space-y-1">
                                                        <Label
                                                            className="text-xs"
                                                            required={
                                                                alloc.ewb_number.trim() !==
                                                                ''
                                                            }
                                                        >
                                                            EWB Valid Until
                                                        </Label>
                                                        <Input
                                                            name={`multi_point_drops[${dIdx}][allocations][${aIdx}][ewb_expiry]`}
                                                            type="date"
                                                            required={
                                                                alloc.ewb_number.trim() !==
                                                                ''
                                                            }
                                                            className="h-9 bg-white"
                                                            value={
                                                                alloc.ewb_expiry
                                                            }
                                                            onChange={(e) =>
                                                                updateAllocation(
                                                                    dIdx,
                                                                    aIdx,
                                                                    {
                                                                        ewb_expiry:
                                                                            e
                                                                                .target
                                                                                .value,
                                                                    },
                                                                )
                                                            }
                                                        />
                                                    </div>
                                                </div>

                                                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                                                    <div className="space-y-1">
                                                        <Label className="text-xs">
                                                            Goods Value (₹)
                                                        </Label>
                                                        <Input
                                                            name={`multi_point_drops[${dIdx}][allocations][${aIdx}][goods_value]`}
                                                            type="number"
                                                            min="0"
                                                            step="0.01"
                                                            className="h-9 bg-white"
                                                            value={
                                                                alloc.goods_value
                                                            }
                                                            onChange={(e) =>
                                                                updateAllocation(
                                                                    dIdx,
                                                                    aIdx,
                                                                    {
                                                                        goods_value:
                                                                            e
                                                                                .target
                                                                                .value,
                                                                    },
                                                                )
                                                            }
                                                        />
                                                    </div>
                                                    <div className="space-y-1 sm:col-span-2">
                                                        <Label className="text-xs">
                                                            Allocation Cargo
                                                            Description
                                                        </Label>
                                                        <Input
                                                            name={`multi_point_drops[${dIdx}][allocations][${aIdx}][goods_description]`}
                                                            className="h-9 bg-white"
                                                            placeholder={
                                                                resolvedPickup?.goods_description ||
                                                                'Optional override'
                                                            }
                                                            value={
                                                                alloc.goods_description
                                                            }
                                                            onChange={(e) =>
                                                                updateAllocation(
                                                                    dIdx,
                                                                    aIdx,
                                                                    {
                                                                        goods_description:
                                                                            e
                                                                                .target
                                                                                .value,
                                                                    },
                                                                )
                                                            }
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </LrfInnerPanel>

            {/* Generated Bilties Preview Table */}
            <div
                className="rounded-lg border border-blue-200 bg-blue-50/30 p-3"
                data-testid="mp-generated-bilties-preview"
            >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-800 uppercase">
                        <FileText
                            className="size-3.5 text-[#0d6efd]"
                            aria-hidden
                        />
                        Generated Bilties on Same Trip (
                        {balance.generatedBilties.length})
                    </h3>
                    <span className="text-[11px] text-muted-foreground">
                        All Bilties persist atomically in one transaction on
                        save.
                    </span>
                </div>

                {balance.generatedBilties.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                        Link each delivery allocation to a pickup point to
                        preview generated Bilties.
                    </p>
                ) : (
                    <div className="overflow-x-auto rounded border border-border bg-white">
                        <table className="w-full min-w-[600px] text-left text-xs">
                            <thead className="bg-slate-50 text-muted-foreground">
                                <tr className="border-b border-border">
                                    <th className="px-2.5 py-2 font-medium">
                                        Bilty #
                                    </th>
                                    <th className="px-2.5 py-2 font-medium">
                                        Leg
                                    </th>
                                    <th className="px-2.5 py-2 font-medium">
                                        Route
                                    </th>
                                    <th className="px-2.5 py-2 font-medium">
                                        Consignor → Consignee
                                    </th>
                                    <th className="px-2.5 py-2 text-right font-medium">
                                        Actual / Charged
                                    </th>
                                    {mayViewFreight ? (
                                        <th className="px-2.5 py-2 text-right font-medium">
                                            Rate &amp; Freight
                                        </th>
                                    ) : null}
                                </tr>
                            </thead>
                            <tbody>
                                {balance.generatedBilties.map((b) => (
                                    <tr
                                        key={`${b.seq}-${b.pickupCode}-${b.dropCode}`}
                                        className="border-b border-border/60"
                                    >
                                        <td className="px-2.5 py-2 font-semibold text-slate-800">
                                            {b.existingLrNumber ??
                                                `Bilty #${b.seq}`}
                                        </td>
                                        <td className="px-2.5 py-2">
                                            <Badge
                                                variant="outline"
                                                className="text-[10px]"
                                            >
                                                {b.pickupCode} → {b.dropCode}
                                            </Badge>
                                        </td>
                                        <td className="px-2.5 py-2">
                                            {b.fromStationName} →{' '}
                                            {b.toStationName}
                                        </td>
                                        <td className="px-2.5 py-2 text-muted-foreground">
                                            {b.consignorName} →{' '}
                                            {b.consigneeName}
                                        </td>
                                        <td className="px-2.5 py-2 text-right tabular-nums">
                                            {formatWeightMt(b.actualWeightMt)} /{' '}
                                            {formatWeightMt(b.chargedWeightMt)}
                                        </td>
                                        {mayViewFreight ? (
                                            <td className="px-2.5 py-2 text-right font-medium tabular-nums">
                                                {freightRateTypeLabel(
                                                    b.rateType,
                                                )}{' '}
                                                @ {b.rate} ={' '}
                                                {formatAmount(b.freightAmount)}
                                            </td>
                                        ) : null}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Lead Additional Charges */}
            <LrfInnerPanel
                title="Additional charges (applied to lead Bilty)"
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
                        name: 'Pickup Weight',
                        value: formatWeightMt(balance.totalPickupMt),
                    },
                    {
                        name: 'Allocated / Charged',
                        value: formatWeightMt(balance.totalChargedMt),
                    },
                    {
                        name: 'Generated Bilties',
                        value: String(balance.generatedBilties.length),
                    },
                    ...(mayViewFreight
                        ? [
                              {
                                  name: 'Total Customer Freight',
                                  value: formatAmount(balance.totalFreight),
                                  hero: true,
                              },
                          ]
                        : []),
                ]}
            />
        </div>
    );
}
