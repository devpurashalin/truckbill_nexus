/**
 * Semantic emphasis for critical operational and financial values.
 * info: informational amounts; warning: TDS / pending / reserved; positive: received / cleared;
 * negative: deductions / negative / overdue / loss; emphasis: primary totals.
 * Important modifiers are required because operational component CSS is unlayered.
 */
export type FinancialTone =
    | 'info'
    | 'warning'
    | 'positive'
    | 'negative'
    | 'emphasis';

export const financialToneClass: Record<FinancialTone, string> = {
    info: 'text-sky-700! dark:text-sky-400!',
    warning: 'text-amber-700! dark:text-amber-400!',
    positive: 'text-emerald-700! dark:text-emerald-400!',
    negative: 'text-red-700! dark:text-red-400!',
    emphasis: 'font-bold! text-slate-900! dark:text-foreground!',
};

/** Zero, hidden or missing amounts stay neutral so only meaningful values draw attention. */
export function toneWhenNonZero(
    value: number | string | null | undefined,
    tone: FinancialTone,
): FinancialTone | undefined {
    const amount = Number(String(value ?? '').replace(/[^0-9.-]/g, ''));

    return Number.isFinite(amount) && amount !== 0 ? tone : undefined;
}
