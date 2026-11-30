import { KG_PER_MT, parseNumeric } from '@/lib/operational-weight';

/**
 * TruckBill display formatting standard (Rules.md §Display Formatting).
 * Presentation only: never feed a formatted value back into a calculation.
 *
 * Amount / Rate: Indian grouping, always 2 decimals (₹1,58,400.00).
 * Percentage: up to 2 decimals, no trailing zeros (1%, 2.5%, 2.75%).
 * Weight / Weight per Unit: MT, up to 3 decimals, no trailing zeros (60 MT, 25.125 MT).
 * Units / Quantity: integer where whole, otherwise up to 3 decimals.
 */

const EMPTY = '—';

const amountFormatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

const percentFormatter = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
});

const upToThreeDecimals = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
});

export function formatAmount(
    value: string | number | null | undefined,
): string {
    const n = parseNumeric(value);

    return n === null ? EMPTY : amountFormatter.format(n);
}

/** Rates follow the amount rule (2 decimals) whatever precision is stored. */
export function formatRate(value: string | number | null | undefined): string {
    return formatAmount(value);
}

export function formatPercent(
    value: string | number | null | undefined,
): string {
    const n = parseNumeric(value);

    return n === null ? EMPTY : `${percentFormatter.format(n)}%`;
}

/** Weight already expressed in MT. */
export function formatWeightMt(
    value: string | number | null | undefined,
): string {
    const n = parseNumeric(value);

    return n === null ? EMPTY : `${upToThreeDecimals.format(n)} MT`;
}

/** Canonical KG weight shown as MT; storage stays in KG. */
export function formatKgAsMt(kg: string | number | null | undefined): string {
    const n = parseNumeric(kg);

    return n === null ? EMPTY : formatWeightMt(n / KG_PER_MT);
}

export function formatQuantity(
    value: string | number | null | undefined,
): string {
    const n = parseNumeric(value);

    return n === null ? EMPTY : upToThreeDecimals.format(n);
}
