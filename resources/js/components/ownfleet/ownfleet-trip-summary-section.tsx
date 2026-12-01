import {
    ArrowLeftRight,
    IndianRupee,
    MapPin,
    Package,
    Signpost,
    TrendingUp,
} from 'lucide-react';
import { OwnFleetDieselPerformanceCard } from '@/components/ownfleet/ownfleet-diesel-performance-card';
import { formatAmount } from '@/lib/display-format';
import { parseNumeric } from '@/lib/operational-weight';
import {
    calculateDieselPerformanceSummary,
    calculateExpectedRunningKm,
    type OwnFleetTripPlanningState,
} from '@/lib/ownfleet-trip';
import { cn } from '@/lib/utils';

type Props = {
    planning: OwnFleetTripPlanningState;
    totalDistanceKm: number;
    totalFreight: number;
    loadMix: {
        full: number;
        half: number;
        empty: number;
    };
    mayViewFreight: boolean;
};

export function OwnFleetTripSummarySection({
    planning,
    totalDistanceKm,
    totalFreight,
    loadMix,
    mayViewFreight,
}: Props) {
    const runningKm = calculateExpectedRunningKm(
        planning.planned_starting_odometer,
        planning.ending_odometer,
    );
    const dieselLiters = parseNumeric(planning.planned_diesel_liters) ?? 0;
    const dieselRate = parseNumeric(planning.diesel_rate_per_liter) ?? 0;
    const dieselCost = dieselLiters * dieselRate;

    const costPerKm =
        totalDistanceKm > 0 && dieselCost > 0
            ? dieselCost / totalDistanceKm
            : null;
    const estProfit = totalFreight - dieselCost;
    const hasFreight = totalFreight > 0;

    const dieselPerformance = calculateDieselPerformanceSummary({
        plannedMileageKmPerLiter: planning.planned_mileage_km_per_liter,
        plannedDieselLiters: planning.planned_diesel_liters,
        dieselRatePerLiter: planning.diesel_rate_per_liter,
        actualTotalKm: runningKm,
    });

    return (
        <section
            className="lrf-section ownfleet-legacy-root"
            data-testid="ownfleet-trip-summary"
        >
            <div className="lrf-section__head lrf-section__head--summary">
                <div className="lrf-section__head-left">
                    <div
                        className="lrf-step-num lrf-step-num--summary"
                        aria-hidden
                    >
                        3
                    </div>
                    <div>
                        <h2 className="lrf-section__title">Trip Summary</h2>
                        <p className="lrf-section__desc">
                            Auto-calculated totals based on route and cargo
                        </p>
                    </div>
                </div>
            </div>

            <div className="lrf-section__body trf-summary-compact">
                <OwnFleetDieselPerformanceCard
                    performance={dieselPerformance}
                    mayViewFreight={mayViewFreight}
                />

                <div
                    className="trf-summary-metrics"
                    data-testid="ownfleet-dynamic-summary"
                >
                    <div className="trf-vehicle-info__item trf-summary-metrics__item">
                        <div
                            className="trf-vehicle-info__icon"
                            style={
                                {
                                    '--ic': '#4f46e5',
                                    '--bg': '#eef2ff',
                                } as React.CSSProperties
                            }
                        >
                            <MapPin className="size-3.5" aria-hidden />
                        </div>
                        <div className="trf-summary-metrics__text">
                            <span className="trf-vehicle-info__name">
                                Distance
                            </span>
                            <span className="trf-vehicle-info__val">
                                {totalDistanceKm > 0
                                    ? `${Number(totalDistanceKm.toFixed(1)).toLocaleString('en-IN')} KM`
                                    : '—'}
                            </span>
                        </div>
                    </div>

                    <div className="trf-vehicle-info__item trf-summary-metrics__item">
                        <div
                            className="trf-vehicle-info__icon"
                            style={
                                {
                                    '--ic': '#0d9488',
                                    '--bg': '#ecfeff',
                                } as React.CSSProperties
                            }
                        >
                            <ArrowLeftRight className="size-3.5" aria-hidden />
                        </div>
                        <div className="trf-summary-metrics__text">
                            <span className="trf-vehicle-info__name">
                                Running KM (End − Start)
                            </span>
                            <span className="trf-vehicle-info__val">
                                {runningKm !== null
                                    ? `${runningKm.toLocaleString('en-IN')} KM`
                                    : '—'}
                            </span>
                        </div>
                    </div>

                    <div className="trf-vehicle-info__item trf-summary-metrics__item">
                        <div
                            className="trf-vehicle-info__icon"
                            style={
                                {
                                    '--ic': '#9333ea',
                                    '--bg': '#faf5ff',
                                } as React.CSSProperties
                            }
                        >
                            <Signpost className="size-3.5" aria-hidden />
                        </div>
                        <div className="trf-summary-metrics__text">
                            <span className="trf-vehicle-info__name">
                                Cost / KM
                            </span>
                            <span className="trf-vehicle-info__val">
                                {!mayViewFreight
                                    ? 'Restricted'
                                    : costPerKm !== null
                                      ? formatAmount(costPerKm)
                                      : '—'}
                            </span>
                        </div>
                    </div>

                    <div className="trf-vehicle-info__item trf-summary-metrics__item">
                        <div
                            className="trf-vehicle-info__icon"
                            style={
                                {
                                    '--ic': '#be185d',
                                    '--bg': '#fdf2f8',
                                } as React.CSSProperties
                            }
                        >
                            <IndianRupee className="size-3.5" aria-hidden />
                        </div>
                        <div className="trf-summary-metrics__text">
                            <span className="trf-vehicle-info__name">
                                Total Freight
                            </span>
                            <span className="trf-vehicle-info__val">
                                {!mayViewFreight
                                    ? 'Restricted'
                                    : hasFreight
                                      ? formatAmount(totalFreight)
                                      : '—'}
                            </span>
                        </div>
                    </div>

                    <div className="trf-vehicle-info__item trf-summary-metrics__item">
                        <div
                            className="trf-vehicle-info__icon"
                            style={
                                {
                                    '--ic': '#f59e0b',
                                    '--bg': '#fffbeb',
                                } as React.CSSProperties
                            }
                        >
                            <Package className="size-3.5" aria-hidden />
                        </div>
                        <div className="trf-summary-metrics__text">
                            <span className="trf-vehicle-info__name">
                                Load Mix
                            </span>
                            <div className="trf-summary-loadmix">
                                <div className="trf-summary-loadmix__line">
                                    <span className="trf-summary-loadmix__key">
                                        Full:
                                    </span>
                                    <span className="trf-summary-loadmix__val">
                                        {loadMix.full}
                                    </span>
                                </div>
                                <div className="trf-summary-loadmix__line">
                                    <span className="trf-summary-loadmix__key">
                                        Half:
                                    </span>
                                    <span className="trf-summary-loadmix__val">
                                        {loadMix.half}
                                    </span>
                                </div>
                                <div className="trf-summary-loadmix__line">
                                    <span className="trf-summary-loadmix__key">
                                        Empty:
                                    </span>
                                    <span className="trf-summary-loadmix__val">
                                        {loadMix.empty}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="trf-vehicle-info__item trf-summary-metrics__item trf-summary-metrics__item--hero">
                        <div
                            className="trf-vehicle-info__icon"
                            style={
                                {
                                    '--ic': '#2563eb',
                                    '--bg': '#eff6ff',
                                } as React.CSSProperties
                            }
                        >
                            <TrendingUp className="size-3.5" aria-hidden />
                        </div>
                        <div className="trf-summary-metrics__text">
                            <span className="trf-vehicle-info__name">
                                Est. Profit
                            </span>
                            <span
                                className={cn(
                                    'trf-vehicle-info__val',
                                    mayViewFreight && hasFreight
                                        ? estProfit >= 0
                                            ? 'trf-vehicle-info__val--profit'
                                            : 'trf-vehicle-info__val--loss'
                                        : undefined,
                                )}
                            >
                                {!mayViewFreight
                                    ? 'Restricted'
                                    : hasFreight
                                      ? formatAmount(estProfit)
                                      : '—'}
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
