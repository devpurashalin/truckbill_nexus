import type { ReviewTone } from './types';

export type ReviewHighlight = {
    tone?: ReviewTone;
    bold?: boolean;
    /** Primary financial total rendered as a prominent summary row. */
    total?: boolean;
};

type HighlightRule = {
    label: RegExp;
    value?: (value: string) => boolean;
    highlight: ReviewHighlight;
};

/** A monetary amount, rate, percentage or plain number (e.g. "₹1,200.00", "2%", "1,250"). */
export function isFigure(value: string): boolean {
    const trimmed = value.trim();

    return (
        /\d/.test(trimmed) &&
        (/[₹%]/.test(trimmed) || /^[-−]?[\d,]+(\.\d+)?$/.test(trimmed))
    );
}

/** An amount or percentage — the shape of tax figures ("₹1,200.00", "2%"). */
function isMoneyOrPercent(value: string): boolean {
    return /\d/.test(value) && /[₹%]/.test(value);
}

/** Numeric value of a displayed figure, ignoring ₹, grouping, % and weight units. */
export function figureValue(value: string): number | null {
    const cleaned = value
        .trim()
        .replace(/[₹,\s]/g, '')
        .replace(/(%|MT|KG)$/i, '')
        .replace('−', '-');

    return /^-?\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : null;
}

const matches = (pattern: RegExp) => (value: string) =>
    pattern.test(value.trim());

/**
 * Rule 46 — critical confirmation values. First matching rule wins; ordinary fields stay plain.
 */
const RULES: HighlightRule[] = [
    {
        label: /status/i,
        value: matches(/cancel/i),
        highlight: { tone: 'danger', bold: true },
    },
    {
        label: /pan status/i,
        value: matches(/^(inactive|inoperative|invalid)/i),
        highlight: { tone: 'danger', bold: true },
    },
    {
        label: /pan status/i,
        value: matches(/^(active|operative|valid)/i),
        highlight: { tone: 'success', bold: true },
    },
    {
        label: /declaration/i,
        value: matches(/^(no|not submitted|not received)$/i),
        highlight: { tone: 'warning', bold: true },
    },
    {
        label: /\btds\b/i,
        value: isMoneyOrPercent,
        highlight: { tone: 'warning', bold: true },
    },
    {
        label: /\b(gst|igst|cgst|sgst)\b/i,
        value: isMoneyOrPercent,
        highlight: { tone: 'info', bold: true },
    },
    {
        label: /customer freight/i,
        value: isFigure,
        highlight: { tone: 'info', bold: true },
    },
    {
        label: /transporter freight/i,
        value: isFigure,
        highlight: { bold: true },
    },
    {
        label: /net payable/i,
        value: isFigure,
        highlight: { tone: 'success', bold: true, total: true },
    },
    {
        label: /book balance/i,
        value: isFigure,
        highlight: { tone: 'success', bold: true },
    },
    {
        label: /outstanding/i,
        value: isFigure,
        highlight: { tone: 'warning', bold: true },
    },
    {
        label: /deduction|recover/i,
        value: isFigure,
        highlight: { tone: 'danger' },
    },
    {
        label: /^(profit|loss)\b/i,
        value: (value) => (figureValue(value) ?? 0) < 0,
        highlight: { tone: 'danger' },
    },
    { label: /^loss\b/i, value: isFigure, highlight: { tone: 'danger' } },
    { label: /^profit\b/i, value: isFigure, highlight: { tone: 'success' } },
    {
        label: /^(grand total|total amount|total payment amount|invoice total|final amount|total payable)$/i,
        value: isFigure,
        highlight: { bold: true, total: true },
    },
];

/** Semantic highlight for a reviewed label/value pair; empty when the value is ordinary. */
export function reviewHighlight(label: string, value: string): ReviewHighlight {
    const rule = RULES.find(
        (candidate) =>
            candidate.label.test(label) &&
            (candidate.value ? candidate.value(value) : true),
    );

    return rule?.highlight ?? {};
}
