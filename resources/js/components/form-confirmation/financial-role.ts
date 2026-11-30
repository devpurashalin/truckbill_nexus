import type { FinancialTone } from '@/lib/financial-tone';
import { parseNumeric } from '@/lib/operational-weight';

/**
 * Semantic meaning of a confirmation figure (Rules §46 / §49). The role, not the screen,
 * decides emphasis so every operation highlights the same values the same way.
 */
export type FinancialRole =
    | 'customerFreight'
    | 'transporterFreight'
    | 'rate'
    | 'tds'
    | 'gst'
    | 'total'
    | 'netPayable'
    | 'payment'
    | 'bookBalance'
    | 'outstanding'
    | 'deduction'
    | 'profitLoss'
    | 'signed'
    | 'neutral';

export type FinancialRoleStyle = {
    tone?: FinancialTone;
    bold: boolean;
};

const FIXED_STYLE: Record<
    Exclude<FinancialRole, 'bookBalance' | 'profitLoss' | 'signed'>,
    FinancialRoleStyle
> = {
    customerFreight: { tone: 'info', bold: true },
    transporterFreight: { bold: true },
    rate: { bold: true },
    tds: { tone: 'warning', bold: true },
    gst: { tone: 'info', bold: true },
    total: { tone: 'emphasis', bold: true },
    netPayable: { tone: 'positive', bold: true },
    payment: { tone: 'positive', bold: true },
    outstanding: { tone: 'warning', bold: true },
    deduction: { tone: 'negative', bold: false },
    neutral: { bold: false },
};

/** Emphasis for a figure; sign-dependent roles colour by the value (negative is always red). */
export function financialRoleStyle(
    role: FinancialRole,
    value?: string | number | null,
): FinancialRoleStyle {
    if (role !== 'bookBalance' && role !== 'profitLoss' && role !== 'signed') {
        return FIXED_STYLE[role];
    }
    const amount = parseNumeric(value) ?? 0;
    if (amount < 0) {
        return { tone: 'negative', bold: true };
    }
    if (amount > 0 && role !== 'signed') {
        return { tone: 'positive', bold: true };
    }

    return { bold: role !== 'signed' };
}
