import { Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import InputError from '@/components/input-error';
import { formatAmount } from '@/lib/display-format';
import { LrfInnerPanel } from '@/pages/branch/lorry-receipts/lr-form-sections';

export type MultiPointPickupDraft = {
    station_id: string;
    consignor_party_id: string;
    weight: string;
    pickup_date: string;
    goods_description: string;
};

export type MultiPointDropDraft = {
    station_id: string;
    consignee_party_id: string;
};

export type BankCashAccountOption = {
    id: string;
    name: string;
    account_type: string;
};

export type OwnFleetTripPlanningState = {
    trip_type: 'one_way' | 'round_trip' | 'multi_point';
    start_at: string;
    expected_end_at: string;
    planned_starting_odometer: string;
    expected_distance: string;
    planned_diesel_liters: string;
    diesel_rate_per_liter: string;
    diesel_budget: string;
    planned_mileage_km_per_liter: string;
    planned_driver_advance: string;
    driver_advance_payment_mode: 'cash' | 'bank';
    driver_advance_bank_cash_account_id: string;
    planning_notes: string;
    multi_point_pickups: MultiPointPickupDraft[];
    multi_point_drops: MultiPointDropDraft[];
};

export const TRIP_TYPE_LABEL: Record<
    OwnFleetTripPlanningState['trip_type'],
    string
> = {
    one_way: 'One Way',
    round_trip: 'Round Trip',
    multi_point: 'Multi-Point',
};

export function emptyOwnFleetPlanningState(
    todayDate: string,
): OwnFleetTripPlanningState {
    return {
        trip_type: 'one_way',
        start_at: `${todayDate}T09:00`,
        expected_end_at: '',
        planned_starting_odometer: '',
        expected_distance: '',
        planned_diesel_liters: '',
        diesel_rate_per_liter: '',
        diesel_budget: '',
        planned_mileage_km_per_liter: '',
        planned_driver_advance: '',
        driver_advance_payment_mode: 'cash',
        driver_advance_bank_cash_account_id: '',
        planning_notes: '',
        multi_point_pickups: [],
        multi_point_drops: [],
    };
}

type NamedOption = { id: string; name: string };
type PartyLite = { id: string; name: string };

type Props = {
    mode: 'create' | 'edit';
    state: OwnFleetTripPlanningState;
    onChange: (patch: Partial<OwnFleetTripPlanningState>) => void;
    vehicleLastOdometer?: string | null;
    mayViewFreight: boolean;
    hasRecordedAdvance?: boolean;
    bankCashAccounts: BankCashAccountOption[];
    stations: NamedOption[];
    consignors: PartyLite[];
    consignees: PartyLite[];
    multiPointUrl?: string | null;
    errors: Record<string, string | undefined>;
};

const fieldClass =
    'flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm';

export function OwnFleetTripPlanningPanel({
    mode,
    state,
    onChange,
    vehicleLastOdometer,
    mayViewFreight,
    hasRecordedAdvance = false,
    bankCashAccounts,
    stations,
    consignors,
    consignees,
    multiPointUrl,
    errors,
}: Props) {
    const updateFuelWithAutoBudget = (
        patch: Partial<OwnFleetTripPlanningState>,
    ) => {
        const nextLiters =
            patch.planned_diesel_liters ?? state.planned_diesel_liters;
        const nextRate =
            patch.diesel_rate_per_liter ?? state.diesel_rate_per_liter;
        const litersNum = Number(nextLiters);
        const rateNum = Number(nextRate);
        const shouldAutoBudget =
            nextLiters.trim() !== '' &&
            nextRate.trim() !== '' &&
            Number.isFinite(litersNum) &&
            Number.isFinite(rateNum) &&
            litersNum >= 0 &&
            rateNum >= 0;

        onChange({
            ...patch,
            ...(shouldAutoBudget
                ? { diesel_budget: (litersNum * rateNum).toFixed(2) }
                : {}),
        });
    };

    const advanceNum = Number(state.planned_driver_advance);
    const hasPositiveAdvance =
        state.planned_driver_advance.trim() !== '' &&
        Number.isFinite(advanceNum) &&
        advanceNum > 0;

    return (
        <div className="space-y-3">
            <LrfInnerPanel
                title="OwnFleet Trip Planning"
                action={
                    <div className="flex items-center gap-1.5">
                        {(
                            Object.entries(TRIP_TYPE_LABEL) as [
                                OwnFleetTripPlanningState['trip_type'],
                                string,
                            ][]
                        ).map(([value, label]) => (
                            <Button
                                key={value}
                                type="button"
                                size="sm"
                                variant={
                                    state.trip_type === value
                                        ? 'default'
                                        : 'outline'
                                }
                                onClick={() => onChange({ trip_type: value })}
                                className="h-7 px-2.5 text-xs"
                            >
                                {label}
                            </Button>
                        ))}
                    </div>
                }
            >
                <input type="hidden" name="trip_type" value={state.trip_type} />

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-1">
                        <Label htmlFor="trip_start_at" className="text-xs">
                            Start Date &amp; Time
                        </Label>
                        <Input
                            id="trip_start_at"
                            name="start_at"
                            type="datetime-local"
                            className="h-9"
                            value={state.start_at}
                            onChange={(e) =>
                                onChange({ start_at: e.target.value })
                            }
                        />
                        <InputError message={errors.start_at} />
                    </div>

                    <div className="space-y-1">
                        <Label
                            htmlFor="trip_expected_end_at"
                            className="text-xs"
                        >
                            Expected End Date &amp; Time
                        </Label>
                        <Input
                            id="trip_expected_end_at"
                            name="expected_end_at"
                            type="datetime-local"
                            className="h-9"
                            value={state.expected_end_at}
                            onChange={(e) =>
                                onChange({ expected_end_at: e.target.value })
                            }
                        />
                        <InputError message={errors.expected_end_at} />
                    </div>

                    <div className="space-y-1">
                        <Label
                            htmlFor="planned_starting_odometer"
                            className="text-xs"
                        >
                            Starting Odometer (KM)
                        </Label>
                        <Input
                            id="planned_starting_odometer"
                            name="planned_starting_odometer"
                            type="number"
                            min="0"
                            step="0.1"
                            className="h-9"
                            placeholder={
                                vehicleLastOdometer
                                    ? `Last: ${vehicleLastOdometer}`
                                    : '0'
                            }
                            value={state.planned_starting_odometer}
                            onChange={(e) =>
                                onChange({
                                    planned_starting_odometer: e.target.value,
                                })
                            }
                        />
                        {vehicleLastOdometer ? (
                            <p className="text-[11px] text-muted-foreground">
                                Truck running meter: {vehicleLastOdometer} KM
                            </p>
                        ) : null}
                        <InputError
                            message={errors.planned_starting_odometer}
                        />
                    </div>

                    <div className="space-y-1">
                        <Label htmlFor="expected_distance" className="text-xs">
                            Expected Distance (KM)
                        </Label>
                        <Input
                            id="expected_distance"
                            name="expected_distance"
                            type="number"
                            min="0"
                            step="0.1"
                            className="h-9"
                            placeholder="0"
                            value={state.expected_distance}
                            onChange={(e) =>
                                onChange({ expected_distance: e.target.value })
                            }
                        />
                        <InputError message={errors.expected_distance} />
                    </div>

                    <div className="space-y-1">
                        <Label
                            htmlFor="planned_diesel_liters"
                            className="text-xs"
                        >
                            Planned Fuel Qty (LTR)
                        </Label>
                        <Input
                            id="planned_diesel_liters"
                            name="planned_diesel_liters"
                            type="number"
                            min="0"
                            step="0.01"
                            className="h-9"
                            placeholder="0.00"
                            value={state.planned_diesel_liters}
                            onChange={(e) =>
                                updateFuelWithAutoBudget({
                                    planned_diesel_liters: e.target.value,
                                })
                            }
                        />
                        <InputError message={errors.planned_diesel_liters} />
                    </div>

                    {mayViewFreight ? (
                        <>
                            <div className="space-y-1">
                                <Label
                                    htmlFor="diesel_rate_per_liter"
                                    className="text-xs"
                                >
                                    Diesel Rate (₹/LTR)
                                </Label>
                                <Input
                                    id="diesel_rate_per_liter"
                                    name="diesel_rate_per_liter"
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className="h-9"
                                    placeholder="0.00"
                                    value={state.diesel_rate_per_liter}
                                    onChange={(e) =>
                                        updateFuelWithAutoBudget({
                                            diesel_rate_per_liter:
                                                e.target.value,
                                        })
                                    }
                                />
                                <InputError
                                    message={errors.diesel_rate_per_liter}
                                />
                            </div>

                            <div className="space-y-1">
                                <Label
                                    htmlFor="diesel_budget"
                                    className="text-xs"
                                >
                                    Diesel Budget (₹)
                                </Label>
                                <Input
                                    id="diesel_budget"
                                    name="diesel_budget"
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className="h-9"
                                    placeholder="0.00"
                                    value={state.diesel_budget}
                                    onChange={(e) =>
                                        onChange({
                                            diesel_budget: e.target.value,
                                        })
                                    }
                                />
                                <p className="text-[11px] text-muted-foreground">
                                    Planning budget only — not posted as an
                                    expense.
                                </p>
                                <InputError message={errors.diesel_budget} />
                            </div>
                        </>
                    ) : null}

                    <div className="space-y-1">
                        <Label
                            htmlFor="planned_mileage_km_per_liter"
                            className="text-xs"
                        >
                            Expected Fuel Efficiency (KM/LTR)
                        </Label>
                        <Input
                            id="planned_mileage_km_per_liter"
                            name="planned_mileage_km_per_liter"
                            type="number"
                            min="0"
                            step="0.01"
                            className="h-9"
                            placeholder="0.00"
                            value={state.planned_mileage_km_per_liter}
                            onChange={(e) =>
                                onChange({
                                    planned_mileage_km_per_liter:
                                        e.target.value,
                                })
                            }
                        />
                        <InputError
                            message={errors.planned_mileage_km_per_liter}
                        />
                    </div>

                    {mayViewFreight ? (
                        <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                                <Label
                                    htmlFor="planned_driver_advance"
                                    className="text-xs"
                                >
                                    Driver Advance (₹)
                                </Label>
                                {hasRecordedAdvance ? (
                                    <Badge
                                        variant="secondary"
                                        className="text-[10px]"
                                    >
                                        Disbursed
                                    </Badge>
                                ) : null}
                            </div>
                            <Input
                                id="planned_driver_advance"
                                name="planned_driver_advance"
                                type="number"
                                min="0"
                                step="0.01"
                                className="h-9"
                                placeholder="0.00"
                                value={state.planned_driver_advance}
                                onChange={(e) =>
                                    onChange({
                                        planned_driver_advance: e.target.value,
                                    })
                                }
                            />
                            <InputError
                                message={errors.planned_driver_advance}
                            />
                        </div>
                    ) : null}

                    {mayViewFreight &&
                    hasPositiveAdvance &&
                    !hasRecordedAdvance &&
                    bankCashAccounts.length > 0 ? (
                        <>
                            <div className="space-y-1">
                                <Label
                                    htmlFor="driver_advance_payment_mode"
                                    className="text-xs"
                                >
                                    Advance Payment Mode
                                </Label>
                                <select
                                    id="driver_advance_payment_mode"
                                    name="driver_advance_payment_mode"
                                    className={fieldClass}
                                    value={state.driver_advance_payment_mode}
                                    onChange={(e) =>
                                        onChange({
                                            driver_advance_payment_mode: e
                                                .target.value as
                                                | 'cash'
                                                | 'bank',
                                        })
                                    }
                                >
                                    <option value="cash">Cash</option>
                                    <option value="bank">Bank</option>
                                </select>
                            </div>

                            <div className="space-y-1">
                                <Label
                                    htmlFor="driver_advance_bank_cash_account_id"
                                    className="text-xs"
                                >
                                    Disburse From Account (optional)
                                </Label>
                                <select
                                    id="driver_advance_bank_cash_account_id"
                                    name="driver_advance_bank_cash_account_id"
                                    className={fieldClass}
                                    value={
                                        state.driver_advance_bank_cash_account_id
                                    }
                                    onChange={(e) =>
                                        onChange({
                                            driver_advance_bank_cash_account_id:
                                                e.target.value,
                                        })
                                    }
                                >
                                    <option value="">
                                        Plan only (record in Manage Expenses
                                        later)
                                    </option>
                                    {bankCashAccounts.map((acc) => (
                                        <option key={acc.id} value={acc.id}>
                                            {acc.name} (
                                            {acc.account_type.toUpperCase()})
                                        </option>
                                    ))}
                                </select>
                                {state.driver_advance_bank_cash_account_id ? (
                                    <p className="text-[11px] text-emerald-700">
                                        Will immediately record{' '}
                                        {formatAmount(
                                            state.planned_driver_advance,
                                        )}{' '}
                                        driver advance.
                                    </p>
                                ) : null}
                            </div>
                        </>
                    ) : null}

                    <div className="space-y-1 sm:col-span-2 lg:col-span-4">
                        <Label htmlFor="planning_notes" className="text-xs">
                            Trip Notes / Instructions
                        </Label>
                        <Input
                            id="planning_notes"
                            name="planning_notes"
                            className="h-9"
                            placeholder="Optional instructions or planning notes for this Trip"
                            value={state.planning_notes}
                            onChange={(e) =>
                                onChange({ planning_notes: e.target.value })
                            }
                        />
                        <InputError message={errors.planning_notes} />
                    </div>
                </div>
            </LrfInnerPanel>

            {state.trip_type === 'multi_point' ? (
                <LrfInnerPanel
                    title="Multi-Point Pickups & Drops"
                    action={
                        mode === 'edit' && multiPointUrl ? (
                            <Button asChild size="sm" variant="outline">
                                <a href={multiPointUrl}>
                                    Open Multi-Point Workspace
                                </a>
                            </Button>
                        ) : (
                            <div className="flex gap-2">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    onClick={() =>
                                        onChange({
                                            multi_point_pickups: [
                                                ...state.multi_point_pickups,
                                                {
                                                    station_id: '',
                                                    consignor_party_id: '',
                                                    weight: '',
                                                    pickup_date:
                                                        state.start_at.slice(
                                                            0,
                                                            10,
                                                        ) ||
                                                        new Date()
                                                            .toISOString()
                                                            .slice(0, 10),
                                                    goods_description: '',
                                                },
                                            ],
                                        })
                                    }
                                >
                                    + Add Pickup
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    onClick={() =>
                                        onChange({
                                            multi_point_drops: [
                                                ...state.multi_point_drops,
                                                {
                                                    station_id: '',
                                                    consignee_party_id: '',
                                                },
                                            ],
                                        })
                                    }
                                >
                                    + Add Drop
                                </Button>
                            </div>
                        )
                    }
                >
                    {mode === 'create' ? (
                        <div className="grid gap-4 lg:grid-cols-2">
                            <div className="space-y-2">
                                <p className="text-xs font-semibold text-muted-foreground uppercase">
                                    Pickups ({state.multi_point_pickups.length})
                                </p>
                                {state.multi_point_pickups.length === 0 ? (
                                    <p className="text-xs text-muted-foreground">
                                        Add intermediate pickup stops if
                                        required, or add them later in Manage
                                        Expenses.
                                    </p>
                                ) : (
                                    state.multi_point_pickups.map(
                                        (pickup, idx) => (
                                            <div
                                                key={idx}
                                                className="grid gap-2 rounded-md border border-border p-2.5 sm:grid-cols-2"
                                            >
                                                <select
                                                    name={`multi_point_pickups[${idx}][station_id]`}
                                                    className={fieldClass}
                                                    required
                                                    value={pickup.station_id}
                                                    onChange={(e) => {
                                                        const next = [
                                                            ...state.multi_point_pickups,
                                                        ];
                                                        next[idx] = {
                                                            ...pickup,
                                                            station_id:
                                                                e.target.value,
                                                        };
                                                        onChange({
                                                            multi_point_pickups:
                                                                next,
                                                        });
                                                    }}
                                                >
                                                    <option value="">
                                                        Pickup Station *
                                                    </option>
                                                    {stations.map((s) => (
                                                        <option
                                                            key={s.id}
                                                            value={s.id}
                                                        >
                                                            {s.name}
                                                        </option>
                                                    ))}
                                                </select>
                                                <select
                                                    name={`multi_point_pickups[${idx}][consignor_party_id]`}
                                                    className={fieldClass}
                                                    value={
                                                        pickup.consignor_party_id
                                                    }
                                                    onChange={(e) => {
                                                        const next = [
                                                            ...state.multi_point_pickups,
                                                        ];
                                                        next[idx] = {
                                                            ...pickup,
                                                            consignor_party_id:
                                                                e.target.value,
                                                        };
                                                        onChange({
                                                            multi_point_pickups:
                                                                next,
                                                        });
                                                    }}
                                                >
                                                    <option value="">
                                                        Consignor (optional)
                                                    </option>
                                                    {consignors.map((p) => (
                                                        <option
                                                            key={p.id}
                                                            value={p.id}
                                                        >
                                                            {p.name}
                                                        </option>
                                                    ))}
                                                </select>
                                                <Input
                                                    name={`multi_point_pickups[${idx}][weight]`}
                                                    type="number"
                                                    min="0.001"
                                                    step="0.001"
                                                    required
                                                    placeholder="Weight (KG) *"
                                                    value={pickup.weight}
                                                    onChange={(e) => {
                                                        const next = [
                                                            ...state.multi_point_pickups,
                                                        ];
                                                        next[idx] = {
                                                            ...pickup,
                                                            weight: e.target
                                                                .value,
                                                        };
                                                        onChange({
                                                            multi_point_pickups:
                                                                next,
                                                        });
                                                    }}
                                                />
                                                <div className="flex items-center gap-1.5">
                                                    <Input
                                                        name={`multi_point_pickups[${idx}][pickup_date]`}
                                                        type="date"
                                                        required
                                                        value={
                                                            pickup.pickup_date
                                                        }
                                                        onChange={(e) => {
                                                            const next = [
                                                                ...state.multi_point_pickups,
                                                            ];
                                                            next[idx] = {
                                                                ...pickup,
                                                                pickup_date:
                                                                    e.target
                                                                        .value,
                                                            };
                                                            onChange({
                                                                multi_point_pickups:
                                                                    next,
                                                            });
                                                        }}
                                                    />
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="destructive"
                                                        onClick={() =>
                                                            onChange({
                                                                multi_point_pickups:
                                                                    state.multi_point_pickups.filter(
                                                                        (
                                                                            _,
                                                                            i,
                                                                        ) =>
                                                                            i !==
                                                                            idx,
                                                                    ),
                                                            })
                                                        }
                                                    >
                                                        <Trash2 className="size-3.5" />
                                                    </Button>
                                                </div>
                                            </div>
                                        ),
                                    )
                                )}
                            </div>

                            <div className="space-y-2">
                                <p className="text-xs font-semibold text-muted-foreground uppercase">
                                    Drops ({state.multi_point_drops.length})
                                </p>
                                {state.multi_point_drops.length === 0 ? (
                                    <p className="text-xs text-muted-foreground">
                                        Add intermediate drop stops if required.
                                    </p>
                                ) : (
                                    state.multi_point_drops.map((drop, idx) => (
                                        <div
                                            key={idx}
                                            className="flex flex-wrap items-center gap-2 rounded-md border border-border p-2.5"
                                        >
                                            <select
                                                name={`multi_point_drops[${idx}][station_id]`}
                                                className={`${fieldClass} flex-1`}
                                                required
                                                value={drop.station_id}
                                                onChange={(e) => {
                                                    const next = [
                                                        ...state.multi_point_drops,
                                                    ];
                                                    next[idx] = {
                                                        ...drop,
                                                        station_id:
                                                            e.target.value,
                                                    };
                                                    onChange({
                                                        multi_point_drops: next,
                                                    });
                                                }}
                                            >
                                                <option value="">
                                                    Drop Station *
                                                </option>
                                                {stations.map((s) => (
                                                    <option
                                                        key={s.id}
                                                        value={s.id}
                                                    >
                                                        {s.name}
                                                    </option>
                                                ))}
                                            </select>
                                            <select
                                                name={`multi_point_drops[${idx}][consignee_party_id]`}
                                                className={`${fieldClass} flex-1`}
                                                value={drop.consignee_party_id}
                                                onChange={(e) => {
                                                    const next = [
                                                        ...state.multi_point_drops,
                                                    ];
                                                    next[idx] = {
                                                        ...drop,
                                                        consignee_party_id:
                                                            e.target.value,
                                                    };
                                                    onChange({
                                                        multi_point_drops: next,
                                                    });
                                                }}
                                            >
                                                <option value="">
                                                    Consignee (optional)
                                                </option>
                                                {consignees.map((p) => (
                                                    <option
                                                        key={p.id}
                                                        value={p.id}
                                                    >
                                                        {p.name}
                                                    </option>
                                                ))}
                                            </select>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="destructive"
                                                onClick={() =>
                                                    onChange({
                                                        multi_point_drops:
                                                            state.multi_point_drops.filter(
                                                                (_, i) =>
                                                                    i !== idx,
                                                            ),
                                                    })
                                                }
                                            >
                                                <Trash2 className="size-3.5" />
                                            </Button>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    ) : (
                        <p className="text-xs text-muted-foreground">
                            {state.multi_point_pickups.length} pickup(s) and{' '}
                            {state.multi_point_drops.length} drop(s) linked to
                            this Trip. Use &ldquo;Open Multi-Point
                            Workspace&rdquo; to adjust stops or freight
                            allocations.
                        </p>
                    )}
                </LrfInnerPanel>
            ) : null}
        </div>
    );
}
