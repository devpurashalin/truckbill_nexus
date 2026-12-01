import {
    AlertTriangle,
    Calculator,
    CalendarClock,
    Fuel,
    Gauge,
    StickyNote,
    Wallet,
} from 'lucide-react';
import InputError from '@/components/input-error';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    formatAmount,
    formatQuantity,
    formatWeightMt,
} from '@/lib/display-format';
import {
    LEGACY_PLANNING_LIMITS,
    calculateDieselBudget,
    calculateExpectedTotalKm,
    calculatePlannedDiesel,
    calculateRatePerKm,
    computeOwnFleetTripSummary,
    dieselTankWarning,
    odometerWarning,
    type BankCashAccountOption,
    type OwnFleetTripPlanningState,
} from '@/lib/ownfleet-trip';
import { cn } from '@/lib/utils';

type Props = {
    state: OwnFleetTripPlanningState;
    onChange: (patch: Partial<OwnFleetTripPlanningState>) => void;
    vehicleLastOdometer?: string | null;
    vehicleDefaultMileage?: string | null;
    vehicleTankCapacity?: string | null;
    routeExpectedDistanceKm?: number | null;
    routeTotals: {
        totalActualMt: number;
        totalChargedMt: number;
        totalFreight: number;
        totalAdditionalCharges: number;
    };
    mayViewFreight: boolean;
    hasRecordedAdvance?: boolean;
    bankCashAccounts: BankCashAccountOption[];
    /** Bilty Date is the Trip Start Date — no separate start datetime. */
    biltyDate?: string | null;
    errors: Record<string, string | undefined>;
};

const fieldClass =
    'flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm';

export function OwnFleetTripPlanningSection({
    state,
    onChange,
    vehicleLastOdometer,
    vehicleDefaultMileage,
    vehicleTankCapacity,
    routeExpectedDistanceKm = null,
    routeTotals,
    mayViewFreight,
    hasRecordedAdvance = false,
    bankCashAccounts,
    biltyDate = null,
    errors,
}: Props) {
    const biltyDateOnly = (biltyDate ?? '').trim().slice(0, 10);
    const syncDerivedFuelAndBudget = (
        patch: Partial<OwnFleetTripPlanningState>,
    ) => {
        const next: OwnFleetTripPlanningState = { ...state, ...patch };
        const manualDiesel =
            patch.planned_diesel_manually_set ??
            next.planned_diesel_manually_set;
        const manualBudget =
            patch.diesel_budget_manually_set ?? next.diesel_budget_manually_set;

        if (!manualDiesel) {
            const autoDiesel = calculatePlannedDiesel(
                next.expected_distance,
                next.planned_mileage_km_per_liter,
            );
            if (autoDiesel !== null) {
                next.planned_diesel_liters = autoDiesel.toFixed(2);
            }
        }

        if (!manualBudget) {
            const autoBudget = calculateDieselBudget(
                next.planned_diesel_liters,
                next.diesel_rate_per_liter,
            );
            if (autoBudget !== null) {
                next.diesel_budget = autoBudget.toFixed(2);
            } else if (
                next.planned_diesel_liters.trim() === '' ||
                next.diesel_rate_per_liter.trim() === ''
            ) {
                next.diesel_budget = '';
            }
        }

        onChange(next);
    };

    const effectiveDistanceNum =
        state.expected_distance.trim() !== ''
            ? Number(state.expected_distance)
            : (routeExpectedDistanceKm ?? 0);
    const derivedEstRangeKm = calculateExpectedTotalKm(
        state.planned_diesel_liters,
        state.planned_mileage_km_per_liter,
    );
    const ratePerKm = calculateRatePerKm(
        state.diesel_budget,
        effectiveDistanceNum,
    );
    const tankWarn = dieselTankWarning(
        state.planned_diesel_liters,
        vehicleTankCapacity,
    );
    const odoWarn = odometerWarning(
        state.planned_starting_odometer,
        vehicleLastOdometer,
    );
    const scheduleInvalid =
        state.expected_end_at.trim() !== '' &&
        biltyDateOnly !== '' &&
        state.expected_end_at.slice(0, 10) < biltyDateOnly;

    const advanceNum = Number(state.planned_driver_advance);
    const hasPositiveAdvance =
        state.planned_driver_advance.trim() !== '' &&
        Number.isFinite(advanceNum) &&
        advanceNum > 0;

    const summary = computeOwnFleetTripSummary({
        totalActualMt: routeTotals.totalActualMt,
        totalChargedMt: routeTotals.totalChargedMt,
        totalFreight: routeTotals.totalFreight,
        totalAdditionalCharges: routeTotals.totalAdditionalCharges,
        planning: {
            ...state,
            expected_distance:
                state.expected_distance.trim() !== ''
                    ? state.expected_distance
                    : routeExpectedDistanceKm && routeExpectedDistanceKm > 0
                      ? routeExpectedDistanceKm.toFixed(1)
                      : '',
        },
    });

    return (
        <div className="space-y-3" data-testid="ownfleet-trip-planning">
            <div className="grid gap-3 lg:grid-cols-2">
                {/* Group 1: Schedule */}
                <div className="rounded-lg border border-border/80 bg-slate-50/50 p-3">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                        <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-700 uppercase">
                            <CalendarClock
                                className="size-3.5 text-[#0d6efd]"
                                aria-hidden
                            />
                            Schedule
                        </h3>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                            <Label className="text-xs">Trip Start Date</Label>
                            <div
                                className="flex h-9 items-center rounded-md border border-dashed border-slate-300 bg-white px-3 text-sm text-slate-700"
                                data-testid="trip-start-date-from-bilty"
                            >
                                {biltyDateOnly !== ''
                                    ? biltyDateOnly
                                    : 'Same as Bilty Date'}
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                                Uses the Bilty Date from Receipt Details. No
                                separate start time.
                            </p>
                            <InputError message={errors.start_at} />
                        </div>
                        <div className="space-y-1">
                            <Label
                                htmlFor="trip_expected_end_at"
                                className="text-xs"
                            >
                                Expected End Date
                            </Label>
                            <Input
                                id="trip_expected_end_at"
                                name="expected_end_at"
                                type="date"
                                min={biltyDateOnly || undefined}
                                className="h-9 bg-white"
                                value={state.expected_end_at.slice(0, 10)}
                                onChange={(e) =>
                                    onChange({
                                        expected_end_at: e.target.value,
                                    })
                                }
                            />
                            {scheduleInvalid ? (
                                <p className="text-[11px] text-red-600">
                                    Expected end date cannot precede the Bilty
                                    Date.
                                </p>
                            ) : null}
                            <InputError message={errors.expected_end_at} />
                        </div>
                    </div>
                </div>

                {/* Group 2: Distance & Vehicle */}
                <div className="rounded-lg border border-border/80 bg-slate-50/50 p-3">
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                        <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-700 uppercase">
                            <Gauge
                                className="size-3.5 text-[#0d6efd]"
                                aria-hidden
                            />
                            Distance &amp; Vehicle
                        </h3>
                        {routeExpectedDistanceKm &&
                        routeExpectedDistanceKm > 0 &&
                        state.expected_distance.trim() !==
                            routeExpectedDistanceKm.toFixed(1) ? (
                            <button
                                type="button"
                                className="text-[11px] font-medium text-[#2A6FDB] hover:underline"
                                onClick={() =>
                                    syncDerivedFuelAndBudget({
                                        expected_distance:
                                            routeExpectedDistanceKm.toFixed(1),
                                    })
                                }
                            >
                                Use route distance (
                                {routeExpectedDistanceKm.toFixed(1)} KM)
                            </button>
                        ) : null}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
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
                                className="h-9 bg-white"
                                placeholder={
                                    vehicleLastOdometer
                                        ? `Last: ${vehicleLastOdometer}`
                                        : '0.0'
                                }
                                value={state.planned_starting_odometer}
                                onChange={(e) =>
                                    onChange({
                                        planned_starting_odometer:
                                            e.target.value,
                                    })
                                }
                            />
                            {vehicleLastOdometer ? (
                                <p className="text-[11px] text-muted-foreground">
                                    Truck running meter:{' '}
                                    <span className="font-medium tabular-nums">
                                        {vehicleLastOdometer} KM
                                    </span>
                                </p>
                            ) : null}
                            {odoWarn ? (
                                <p
                                    className="flex items-center gap-1 text-[11px] text-amber-800"
                                    role="status"
                                >
                                    <AlertTriangle
                                        className="size-3 shrink-0"
                                        aria-hidden
                                    />
                                    <span>{odoWarn}</span>
                                </p>
                            ) : null}
                            <InputError
                                message={errors.planned_starting_odometer}
                            />
                        </div>

                        <div className="space-y-1">
                            <Label
                                htmlFor="expected_distance"
                                className="text-xs"
                            >
                                Expected Distance (KM)
                            </Label>
                            <Input
                                id="expected_distance"
                                name="expected_distance"
                                type="number"
                                min="0"
                                step="0.1"
                                className="h-9 bg-white"
                                placeholder={
                                    routeExpectedDistanceKm &&
                                    routeExpectedDistanceKm > 0
                                        ? `Auto: ${routeExpectedDistanceKm.toFixed(1)}`
                                        : '0.0'
                                }
                                value={state.expected_distance}
                                onChange={(e) =>
                                    syncDerivedFuelAndBudget({
                                        expected_distance: e.target.value,
                                    })
                                }
                            />
                            {derivedEstRangeKm !== null ? (
                                <p className="text-[11px] text-muted-foreground">
                                    Fuel range at planned efficiency:{' '}
                                    <span className="font-medium tabular-nums">
                                        {derivedEstRangeKm.toFixed(0)} KM
                                    </span>
                                </p>
                            ) : null}
                            <InputError message={errors.expected_distance} />
                        </div>
                    </div>
                </div>
            </div>

            {/* Group 3: Diesel Planning */}
            <div className="rounded-lg border border-border/80 bg-slate-50/50 p-3">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-700 uppercase">
                        <Fuel className="size-3.5 text-[#0d6efd]" aria-hidden />
                        Diesel Planning
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                        {vehicleDefaultMileage ? (
                            <span>
                                Truck baseline: {vehicleDefaultMileage} KM/LTR
                            </span>
                        ) : null}
                        {vehicleTankCapacity ? (
                            <span>
                                Tank capacity: {vehicleTankCapacity} LTR
                            </span>
                        ) : null}
                        <Badge
                            variant="outline"
                            className="border-amber-200 bg-amber-50 text-[10px] text-amber-900"
                        >
                            Planning only — not posted to accounts
                        </Badge>
                    </div>
                </div>

                <div
                    className={
                        mayViewFreight
                            ? 'grid gap-3 sm:grid-cols-2 lg:grid-cols-4'
                            : 'grid gap-3 sm:grid-cols-2'
                    }
                >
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
                            max={LEGACY_PLANNING_LIMITS.maxMileage}
                            step="0.01"
                            className="h-9 bg-white"
                            placeholder={vehicleDefaultMileage ?? '0.00'}
                            value={state.planned_mileage_km_per_liter}
                            onChange={(e) =>
                                syncDerivedFuelAndBudget({
                                    planned_mileage_km_per_liter:
                                        e.target.value,
                                })
                            }
                        />
                        <InputError
                            message={errors.planned_mileage_km_per_liter}
                        />
                    </div>

                    <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                            <Label
                                htmlFor="planned_diesel_liters"
                                className="text-xs"
                            >
                                Planned Diesel Qty (LTR)
                            </Label>
                            {state.planned_diesel_manually_set &&
                            state.expected_distance.trim() !== '' &&
                            state.planned_mileage_km_per_liter.trim() !== '' ? (
                                <button
                                    type="button"
                                    className="text-[11px] font-medium text-[#2A6FDB] hover:underline"
                                    onClick={() =>
                                        syncDerivedFuelAndBudget({
                                            planned_diesel_manually_set: false,
                                        })
                                    }
                                >
                                    Auto-calc
                                </button>
                            ) : null}
                        </div>
                        <Input
                            id="planned_diesel_liters"
                            name="planned_diesel_liters"
                            type="number"
                            min="0"
                            max={LEGACY_PLANNING_LIMITS.maxDieselLiters}
                            step="0.01"
                            className="h-9 bg-white tabular-nums"
                            placeholder="0.00"
                            value={state.planned_diesel_liters}
                            onChange={(e) =>
                                syncDerivedFuelAndBudget({
                                    planned_diesel_liters: e.target.value,
                                    planned_diesel_manually_set:
                                        e.target.value.trim() !== '',
                                })
                            }
                        />
                        {!state.planned_diesel_manually_set &&
                        calculatePlannedDiesel(
                            state.expected_distance,
                            state.planned_mileage_km_per_liter,
                        ) !== null ? (
                            <p className="flex items-center gap-1 text-[11px] text-emerald-700">
                                <Calculator className="size-3" aria-hidden />
                                Auto: Distance ÷ Efficiency
                            </p>
                        ) : null}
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
                                    max={LEGACY_PLANNING_LIMITS.maxDieselRate}
                                    step="0.01"
                                    className="h-9 bg-white tabular-nums"
                                    placeholder="0.00"
                                    value={state.diesel_rate_per_liter}
                                    onChange={(e) =>
                                        syncDerivedFuelAndBudget({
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
                                <div className="flex items-center justify-between gap-2">
                                    <Label
                                        htmlFor="diesel_budget"
                                        className="text-xs"
                                    >
                                        Diesel Budget (₹)
                                    </Label>
                                    {state.diesel_budget_manually_set ? (
                                        <button
                                            type="button"
                                            className="text-[11px] font-medium text-[#2A6FDB] hover:underline"
                                            onClick={() =>
                                                syncDerivedFuelAndBudget({
                                                    diesel_budget_manually_set: false,
                                                })
                                            }
                                        >
                                            Auto-calc
                                        </button>
                                    ) : null}
                                </div>
                                <Input
                                    id="diesel_budget"
                                    name="diesel_budget"
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className="h-9 border-blue-200 bg-blue-50/40 font-semibold tabular-nums"
                                    placeholder="0.00"
                                    value={state.diesel_budget}
                                    onChange={(e) =>
                                        onChange({
                                            diesel_budget: e.target.value,
                                            diesel_budget_manually_set:
                                                e.target.value.trim() !== '',
                                        })
                                    }
                                />
                                {ratePerKm !== null ? (
                                    <p className="text-[11px] text-slate-600 tabular-nums">
                                        Fuel cost / KM:{' '}
                                        <span className="font-semibold">
                                            {formatAmount(ratePerKm)}
                                        </span>
                                    </p>
                                ) : null}
                                <InputError message={errors.diesel_budget} />
                            </div>
                        </>
                    ) : null}
                </div>

                {tankWarn ? (
                    <div
                        role="status"
                        data-testid="diesel-tank-warning"
                        className="mt-2.5 flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-950"
                    >
                        <AlertTriangle
                            className="size-3.5 shrink-0"
                            aria-hidden
                        />
                        <span>{tankWarn}</span>
                    </div>
                ) : null}
            </div>

            {/* Groups 4 & 5: Driver Planning + Additional */}
            <div className="grid gap-3 lg:grid-cols-2">
                {mayViewFreight ? (
                    <div className="rounded-lg border border-border/80 bg-slate-50/50 p-3">
                        <div className="mb-2.5 flex items-center justify-between gap-2">
                            <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-700 uppercase">
                                <Wallet
                                    className="size-3.5 text-[#0d6efd]"
                                    aria-hidden
                                />
                                Driver Planning
                            </h3>
                            {hasRecordedAdvance ? (
                                <Badge
                                    variant="secondary"
                                    className="text-[10px]"
                                >
                                    Advance Disbursed
                                </Badge>
                            ) : (
                                <span className="text-[11px] text-muted-foreground">
                                    Planned unless account chosen
                                </span>
                            )}
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1">
                                <Label
                                    htmlFor="planned_driver_advance"
                                    className="text-xs"
                                >
                                    Driver Advance (₹)
                                </Label>
                                <Input
                                    id="planned_driver_advance"
                                    name="planned_driver_advance"
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className="h-9 bg-white tabular-nums"
                                    placeholder="0.00"
                                    value={state.planned_driver_advance}
                                    onChange={(e) =>
                                        onChange({
                                            planned_driver_advance:
                                                e.target.value,
                                        })
                                    }
                                />
                                <InputError
                                    message={errors.planned_driver_advance}
                                />
                            </div>

                            {hasPositiveAdvance &&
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
                                            className={`${fieldClass} bg-white`}
                                            value={
                                                state.driver_advance_payment_mode
                                            }
                                            onChange={(e) =>
                                                onChange({
                                                    driver_advance_payment_mode:
                                                        e.target.value as
                                                            | 'cash'
                                                            | 'bank',
                                                })
                                            }
                                        >
                                            <option value="cash">Cash</option>
                                            <option value="bank">Bank</option>
                                        </select>
                                    </div>
                                    <div className="space-y-1 sm:col-span-2">
                                        <Label
                                            htmlFor="driver_advance_bank_cash_account_id"
                                            className="text-xs"
                                        >
                                            Disburse From Account (optional)
                                        </Label>
                                        <select
                                            id="driver_advance_bank_cash_account_id"
                                            name="driver_advance_bank_cash_account_id"
                                            className={`${fieldClass} bg-white`}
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
                                                Plan only (record later in
                                                Manage Expenses)
                                            </option>
                                            {bankCashAccounts.map((acc) => (
                                                <option
                                                    key={acc.id}
                                                    value={acc.id}
                                                >
                                                    {acc.name} (
                                                    {acc.account_type.toUpperCase()}
                                                    )
                                                </option>
                                            ))}
                                        </select>
                                        {state.driver_advance_bank_cash_account_id ? (
                                            <p className="text-[11px] font-medium text-emerald-700">
                                                Will immediately record{' '}
                                                {formatAmount(
                                                    state.planned_driver_advance,
                                                )}{' '}
                                                driver advance voucher on save.
                                            </p>
                                        ) : null}
                                    </div>
                                </>
                            ) : null}
                        </div>
                    </div>
                ) : null}

                <div
                    className={
                        mayViewFreight
                            ? 'rounded-lg border border-border/80 bg-slate-50/50 p-3'
                            : 'rounded-lg border border-border/80 bg-slate-50/50 p-3 lg:col-span-2'
                    }
                >
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                        <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-700 uppercase">
                            <StickyNote
                                className="size-3.5 text-[#0d6efd]"
                                aria-hidden
                            />
                            Additional
                        </h3>
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor="planning_notes" className="text-xs">
                            Trip Notes / Instructions
                        </Label>
                        <Input
                            id="planning_notes"
                            name="planning_notes"
                            className="h-9 bg-white"
                            placeholder="Route checkpoints, permit notes, or driver instructions"
                            value={state.planning_notes}
                            onChange={(e) =>
                                onChange({ planning_notes: e.target.value })
                            }
                        />
                        <InputError message={errors.planning_notes} />
                    </div>
                </div>
            </div>

            {/* Dynamic Planned Summary Bar (clearly separated from actual expenses) */}
            <div
                className="rounded-lg border border-blue-200/80 bg-blue-50/30 p-3"
                data-testid="ownfleet-dynamic-summary"
            >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                        Live Trip Planning Summary
                    </span>
                    <Badge
                        variant="outline"
                        className="border-amber-200 bg-amber-50 text-[10px] text-amber-900"
                    >
                        Planned Estimates vs Actual Expenses (posted later in
                        Manage Expenses)
                    </Badge>
                </div>

                <div
                    className={cn(
                        'grid grid-cols-2 gap-2',
                        mayViewFreight ? 'sm:grid-cols-4' : 'sm:grid-cols-4',
                    )}
                >
                    {[
                        {
                            name: 'Actual Weight',
                            value: formatWeightMt(summary.totalActualMt),
                        },
                        {
                            name: 'Charged Weight',
                            value: formatWeightMt(summary.totalChargedMt),
                        },
                        {
                            name: 'Expected Distance',
                            value: `${formatQuantity(summary.expectedDistanceKm)} KM`,
                        },
                        {
                            name: 'Planned Diesel Qty',
                            value: `${formatQuantity(summary.plannedDieselLiters)} LTR`,
                        },
                        ...(mayViewFreight
                            ? [
                                  {
                                      name: 'Total Customer Freight',
                                      value: formatAmount(
                                          summary.totalCustomerFreight,
                                      ),
                                      tone: 'positive' as const,
                                  },
                                  {
                                      name: 'Planned Diesel Budget',
                                      value: formatAmount(summary.dieselBudget),
                                      tone: 'warning' as const,
                                  },
                                  {
                                      name: 'Planned Driver Advance',
                                      value: formatAmount(
                                          summary.plannedDriverAdvance,
                                      ),
                                      tone: 'info' as const,
                                  },
                                  {
                                      name: 'Est. Margin (Plan)',
                                      value: formatAmount(
                                          summary.estimatedContribution,
                                      ),
                                      hero: true,
                                  },
                              ]
                            : []),
                    ].map((item) => (
                        <div
                            key={item.name}
                            className={cn(
                                'lrf-metric',
                                'hero' in item &&
                                    item.hero &&
                                    'lrf-metric--hero',
                                'tone' in item &&
                                    item.tone === 'positive' &&
                                    'lrf-metric--positive',
                                'tone' in item &&
                                    item.tone === 'warning' &&
                                    'lrf-metric--warning',
                                'tone' in item &&
                                    item.tone === 'info' &&
                                    'lrf-metric--info',
                            )}
                        >
                            <div className="lrf-metric__name">{item.name}</div>
                            <div className="lrf-metric__val">{item.value}</div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
