import {
    AlertCircle,
    CheckCircle2,
    Gauge,
    Info,
    MinusCircle,
} from 'lucide-react';
import { useState } from 'react';
import type { OwnFleetDieselPerformance } from '@/lib/ownfleet-trip';
import { cn } from '@/lib/utils';

type MetricInfoKey =
    | 'expected'
    | 'actual'
    | 'difference-km'
    | 'difference-ltr'
    | 'rate'
    | 'difference-amount';

function formatNum(value: number | null | undefined): string {
    if (value === null || value === undefined) {
        return '—';
    }
    return Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

export function OwnFleetDieselPerformanceCard({
    performance,
    mayViewFreight,
}: {
    performance: OwnFleetDieselPerformance | null;
    mayViewFreight: boolean;
}) {
    const [activeInfoKey, setActiveInfoKey] = useState<MetricInfoKey | null>(
        null,
    );

    if (!performance) {
        return null;
    }

    const hasActual =
        performance.actual_total_km !== null && performance.actual_total_km > 0;
    const isUnder = hasActual && performance.performance_status === 'under';
    const isWithin = hasActual && performance.performance_status === 'within';
    const isOver = hasActual && performance.performance_status === 'over';

    const themeClass = !hasActual
        ? 'trip-performance-card--pending'
        : isUnder
          ? 'trip-performance-card--under'
          : isWithin
            ? 'trip-performance-card--within'
            : 'trip-performance-card--over';

    const badgeLabel = isUnder
        ? 'Actual is less than expected'
        : isWithin
          ? 'Actual is equal to expected'
          : 'Actual is more than expected';

    const statusClass = !hasActual
        ? 'trip-performance-status--pending'
        : isUnder
          ? 'trip-performance-status--under'
          : isWithin
            ? 'trip-performance-status--within'
            : 'trip-performance-status--over';

    const diffKmDisplay = !hasActual
        ? '—'
        : isUnder
          ? `${formatNum(performance.unused_km)} KM`
          : isOver
            ? `+${formatNum(performance.extra_km)} KM`
            : '0 KM';

    const diffLtrDisplay = !hasActual
        ? '—'
        : isUnder
          ? `${formatNum(performance.unused_diesel_liters)} LTR`
          : isOver
            ? `+${formatNum(performance.extra_diesel_liters)} LTR`
            : '0 LTR';

    const diffAmountDisplay = !hasActual
        ? '—'
        : !mayViewFreight
          ? 'Restricted'
          : isUnder
            ? `₹${formatNum(performance.remaining_amount)}`
            : '₹0';

    const toneClass = !hasActual
        ? 'trip-performance-metrics__value--muted'
        : isUnder
          ? 'trip-performance-metrics__value--under'
          : isOver
            ? 'trip-performance-metrics__value--over'
            : 'trip-performance-metrics__value--within';

    const statusTitle = !hasActual
        ? 'Actual running KM will appear after trip completion or end meter reading.'
        : isUnder
          ? 'Customer has unused booked KM.'
          : isWithin
            ? 'Perfect Trip.'
            : 'Truck exceeded expected running.';

    const statusSubtitle = !hasActual
        ? ''
        : isUnder && mayViewFreight
          ? `Remaining amount payable: ₹${formatNum(performance.remaining_amount)}`
          : 'No remaining amount payable.';

    const infoHint = (key: MetricInfoKey): string => {
        if (key === 'expected') {
            return `Expected Diesel (${formatNum(performance.planned_diesel_liters)} LTR) × Planned Mileage (${formatNum(performance.planned_mileage_km_per_liter)} KM/LTR) = ${formatNum(performance.expected_total_km)} KM`;
        }
        if (key === 'actual') {
            return 'End Meter Reading − Start Meter Reading';
        }
        if (key === 'difference-km') {
            return 'Difference between Actual Running KM and Expected Running KM';
        }
        if (key === 'difference-ltr') {
            return 'Difference KM ÷ Planned Fuel Average (KM/LTR)';
        }
        if (key === 'rate') {
            return '(Expected Diesel × Diesel Rate) ÷ Expected Running KM';
        }
        return 'Unused KM × Rate / KM when Actual Running < Expected Running';
    };

    const toggleInfo = (key: MetricInfoKey) => {
        setActiveInfoKey((current) => (current === key ? null : key));
    };

    return (
        <div
            className={cn('trip-performance-card', themeClass)}
            data-testid="ownfleet-diesel-performance-card"
        >
            <div className="trip-performance-card__header">
                <h3 className="trip-performance-card__title">
                    <Gauge className="size-4" aria-hidden />
                    Expected vs Actual Performance
                </h3>
                {hasActual ? (
                    <span className="trip-performance-card__badge">
                        {isUnder ? (
                            <AlertCircle className="size-3.5" aria-hidden />
                        ) : isWithin ? (
                            <MinusCircle className="size-3.5" aria-hidden />
                        ) : (
                            <CheckCircle2 className="size-3.5" aria-hidden />
                        )}
                        {badgeLabel}
                    </span>
                ) : null}
            </div>

            <div className="trip-performance-card__body">
                <div className="trip-performance-metrics">
                    <div className="trip-performance-metrics__item">
                        <div className="trip-performance-metrics__label trip-performance-metrics__label--with-info">
                            <span>Expected Running</span>
                            <button
                                type="button"
                                onClick={() => toggleInfo('expected')}
                                title={infoHint('expected')}
                                aria-label="How Expected Running is calculated"
                                className="text-slate-400 hover:text-blue-600"
                            >
                                <Info className="size-3" />
                            </button>
                        </div>
                        <div className="trip-performance-metrics__value">
                            {`${formatNum(performance.expected_total_km)} KM`}
                        </div>
                    </div>

                    <div className="trip-performance-metrics__divider" />

                    <div className="trip-performance-metrics__item">
                        <div className="trip-performance-metrics__label trip-performance-metrics__label--with-info">
                            <span>Actual Running</span>
                            <button
                                type="button"
                                onClick={() => toggleInfo('actual')}
                                title={infoHint('actual')}
                                aria-label="How Actual Running is calculated"
                                className="text-slate-400 hover:text-blue-600"
                            >
                                <Info className="size-3" />
                            </button>
                        </div>
                        <div className="trip-performance-metrics__value">
                            {hasActual
                                ? `${formatNum(performance.actual_total_km)} KM`
                                : '—'}
                        </div>
                    </div>

                    <div className="trip-performance-metrics__divider" />

                    <div className="trip-performance-metrics__item">
                        <div className="trip-performance-metrics__label trip-performance-metrics__label--with-info">
                            <span>Difference KM</span>
                            <button
                                type="button"
                                onClick={() => toggleInfo('difference-km')}
                                title={infoHint('difference-km')}
                                aria-label="How Difference KM is calculated"
                                className="text-slate-400 hover:text-blue-600"
                            >
                                <Info className="size-3" />
                            </button>
                        </div>
                        <div
                            className={cn(
                                'trip-performance-metrics__value',
                                toneClass,
                            )}
                        >
                            {diffKmDisplay}
                        </div>
                    </div>

                    <div className="trip-performance-metrics__divider" />

                    <div className="trip-performance-metrics__item">
                        <div className="trip-performance-metrics__label trip-performance-metrics__label--with-info">
                            <span>Difference LTR</span>
                            <button
                                type="button"
                                onClick={() => toggleInfo('difference-ltr')}
                                title={infoHint('difference-ltr')}
                                aria-label="How Difference LTR is calculated"
                                className="text-slate-400 hover:text-blue-600"
                            >
                                <Info className="size-3" />
                            </button>
                        </div>
                        <div
                            className={cn(
                                'trip-performance-metrics__value',
                                toneClass,
                            )}
                        >
                            {diffLtrDisplay}
                        </div>
                    </div>

                    <div className="trip-performance-metrics__divider" />

                    <div className="trip-performance-metrics__item">
                        <div className="trip-performance-metrics__label trip-performance-metrics__label--with-info">
                            <span>Rate / KM</span>
                            <button
                                type="button"
                                onClick={() => toggleInfo('rate')}
                                title={infoHint('rate')}
                                aria-label="How Rate / KM is calculated"
                                className="text-slate-400 hover:text-blue-600"
                            >
                                <Info className="size-3" />
                            </button>
                        </div>
                        <div className="trip-performance-metrics__value">
                            {!mayViewFreight
                                ? 'Restricted'
                                : performance.rate_per_km !== null
                                  ? `₹${formatNum(performance.rate_per_km)}`
                                  : '—'}
                        </div>
                    </div>

                    <div className="trip-performance-metrics__divider trip-performance-metrics__divider--amount" />

                    <div className="trip-performance-metrics__item trip-performance-metrics__item--amount">
                        <div className="trip-performance-metrics__label trip-performance-metrics__label--with-info">
                            <span>Difference Amount</span>
                            <button
                                type="button"
                                onClick={() => toggleInfo('difference-amount')}
                                title={infoHint('difference-amount')}
                                aria-label="How Difference Amount is calculated"
                                className="text-slate-400 hover:text-blue-600"
                            >
                                <Info className="size-3" />
                            </button>
                        </div>
                        <div
                            className={cn(
                                'trip-performance-metrics__value',
                                toneClass,
                            )}
                        >
                            {diffAmountDisplay}
                        </div>
                    </div>
                </div>

                {activeInfoKey ? (
                    <div className="mt-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700">
                        {infoHint(activeInfoKey)}
                    </div>
                ) : null}

                <div className={cn('trip-performance-status', statusClass)}>
                    <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <div>
                        <span className="trip-performance-status__title">
                            {statusTitle}
                        </span>
                        {statusSubtitle ? (
                            <span className="trip-performance-status__subtitle">
                                {statusSubtitle}
                            </span>
                        ) : null}
                    </div>
                </div>
            </div>
        </div>
    );
}
