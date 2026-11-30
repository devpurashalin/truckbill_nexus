import { cn } from '@/lib/utils';
import { reviewHighlight } from './highlight';
import type { ReviewHighlight } from './highlight';
import type { ReviewTone } from './types';

export const REVIEW_TONE_CLASS: Record<ReviewTone, string> = {
    warning: 'rounded bg-amber-100 px-1.5 py-0.5 text-amber-900',
    danger: 'rounded bg-red-100 px-1.5 py-0.5 text-red-800',
    success: 'rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800',
    info: 'rounded bg-sky-100 px-1.5 py-0.5 text-sky-900',
};

export function displayValue(value: string): string {
    return value.trim() === '' ? '—' : value;
}

/** Explicit tone / bold wins; otherwise the global highlight rules (Rule 46) apply. */
export function resolveHighlight(
    label: string,
    value: string,
    explicit: { tone?: ReviewTone; bold?: boolean },
): ReviewHighlight {
    if (explicit.tone || explicit.bold) {
        return { tone: explicit.tone, bold: explicit.bold };
    }

    return reviewHighlight(label, value);
}

export function ReviewValue({
    value,
    tone,
    bold,
}: {
    value: string;
    tone?: ReviewTone;
    bold?: boolean;
}) {
    if (!tone && !bold) {
        return <>{displayValue(value)}</>;
    }

    return (
        <span
            className={cn(
                'inline-block tabular-nums',
                tone && REVIEW_TONE_CLASS[tone],
                bold && 'font-bold',
            )}
            data-review-tone={tone ?? (bold ? 'strong' : undefined)}
        >
            {displayValue(value)}
        </span>
    );
}
