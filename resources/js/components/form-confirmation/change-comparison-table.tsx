import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { formatSignedAmount } from '@/lib/display-format';
import { cn } from '@/lib/utils';
import { figureValue, isFigure } from './highlight';
import { displayValue, resolveHighlight, ReviewValue } from './review-value';
import type { ChangeReview } from './types';

const CHANGE_TYPE_LABEL: Record<ChangeReview['changeType'], string> = {
    modified: 'Changed',
    added: 'Added',
    removed: 'Removed',
};

const CHANGE_TYPE_CLASS: Record<ChangeReview['changeType'], string> = {
    modified: 'bg-amber-100 text-amber-900',
    added: 'bg-emerald-100 text-emerald-800',
    removed: 'bg-red-100 text-red-800',
};

type ChangeDifference = {
    direction: 'up' | 'down';
    /** Signed money difference; null when the values are not amounts. */
    amount: string | null;
};

/** Increase / decrease of a changed figure; null when either side is not a number. */
function changeDifference(change: ChangeReview): ChangeDifference | null {
    const previous = figureValue(change.previous);
    const next = figureValue(change.next);
    if (previous === null || next === null || previous === next) {
        return null;
    }
    const isMoney = change.previous.includes('₹') && change.next.includes('₹');

    return {
        direction: next > previous ? 'up' : 'down',
        amount: isMoney ? formatSignedAmount(next - previous) : null,
    };
}

function groupChanges(
    changes: ChangeReview[],
): { title: string | null; changes: ChangeReview[] }[] {
    const groups: { title: string | null; changes: ChangeReview[] }[] = [];
    for (const change of changes) {
        const title = change.group?.trim() || null;
        const current = groups[groups.length - 1];
        if (current && current.title === title) {
            current.changes.push(change);
        } else {
            groups.push({ title, changes: [change] });
        }
    }
    return groups;
}

/**
 * Edit confirmation comparison (Rules §49): Field | Previous | Revised for changed fields only,
 * with Added / Removed rows and the signed difference of changed amounts.
 *
 * `compact` keeps rows on one line in a narrower column: modified rows rely on their amber
 * highlight instead of a "Changed" badge, and the Revised column gets the extra width.
 */
export function ChangeComparisonTable({
    changes,
    compact = false,
}: {
    changes: ChangeReview[];
    compact?: boolean;
}) {
    return (
        <div className="overflow-x-auto rounded-md border border-border">
            <table
                className={cn(
                    'w-full border-collapse text-left',
                    compact ? 'min-w-0 text-xs' : 'min-w-[32rem] text-sm',
                )}
                data-testid="change-comparison-table"
            >
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                    <tr>
                        <th
                            scope="col"
                            className={cn(
                                'font-medium',
                                compact
                                    ? 'w-[28%] px-2 py-1'
                                    : 'w-[28%] px-2.5 py-1.5',
                            )}
                        >
                            Field
                        </th>
                        <th
                            scope="col"
                            className={cn(
                                'font-medium',
                                compact
                                    ? 'w-[28%] px-2 py-1'
                                    : 'w-[33%] px-2.5 py-1.5',
                            )}
                        >
                            Previous
                        </th>
                        <th
                            scope="col"
                            className={cn(
                                'font-medium',
                                compact ? 'px-2 py-1' : 'px-2.5 py-1.5',
                            )}
                        >
                            Revised
                        </th>
                    </tr>
                </thead>
                {groupChanges(changes).map((group, index) => (
                    <tbody key={`${group.title ?? 'changes'}-${index}`}>
                        {group.title ? (
                            <tr>
                                <th
                                    colSpan={3}
                                    scope="rowgroup"
                                    className="border-t border-border bg-muted/30 px-2.5 py-1 text-left text-xs font-semibold tracking-wide text-foreground uppercase"
                                >
                                    {group.title}
                                </th>
                            </tr>
                        ) : null}
                        {group.changes.map((change) => (
                            <ChangeRow
                                key={`${group.title ?? ''}-${change.label}`}
                                change={change}
                                showModifiedBadge={!compact}
                                compact={compact}
                            />
                        ))}
                    </tbody>
                ))}
            </table>
        </div>
    );
}

function ChangeRow({
    change,
    showModifiedBadge,
    compact,
}: {
    change: ChangeReview;
    showModifiedBadge: boolean;
    compact: boolean;
}) {
    const difference = changeDifference(change);
    const figure = isFigure(change.next) || isFigure(change.previous);
    const nextHighlight = resolveHighlight(change.label, change.next, {
        tone: change.nextTone,
        bold: change.bold,
    });
    const cellPad = compact ? 'px-2 py-1' : 'px-2.5 py-1.5';

    return (
        <tr
            className="border-t border-border/60 bg-amber-50/40 dark:bg-amber-950/10"
            data-change-type={change.changeType}
            data-change-direction={difference?.direction}
        >
            <td
                className={cn('border-l-2 border-amber-400 align-top', cellPad)}
            >
                <span className="font-medium text-foreground">
                    {change.label}
                </span>
                {showModifiedBadge || change.changeType !== 'modified' ? (
                    <span
                        className={cn(
                            'ml-2 rounded px-1.5 py-0.5 text-xs font-semibold',
                            CHANGE_TYPE_CLASS[change.changeType],
                        )}
                    >
                        {CHANGE_TYPE_LABEL[change.changeType]}
                    </span>
                ) : null}
            </td>
            <td
                className={cn(
                    'align-top break-words text-muted-foreground',
                    cellPad,
                    figure && 'tabular-nums',
                    !change.previousTone &&
                        'line-through decoration-muted-foreground/50',
                )}
            >
                <ReviewValue
                    value={change.previous}
                    tone={change.previousTone}
                    bold={change.bold}
                />
            </td>
            <td className={cn('align-top break-words', cellPad)}>
                <span className="inline-flex flex-wrap items-center gap-1.5">
                    {nextHighlight.tone || nextHighlight.bold ? (
                        <ReviewValue
                            value={change.next}
                            tone={nextHighlight.tone}
                            bold={nextHighlight.bold}
                        />
                    ) : (
                        <span
                            className={cn(
                                'rounded bg-warning/15 px-1 py-0.5 text-foreground',
                                figure && 'font-bold tabular-nums',
                            )}
                        >
                            {displayValue(change.next)}
                        </span>
                    )}
                    {difference ? (
                        <span
                            className={cn(
                                'inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-xs font-semibold tabular-nums',
                                difference.direction === 'up'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-red-50 text-red-700',
                            )}
                            data-testid="change-difference"
                        >
                            {difference.direction === 'up' ? (
                                <ArrowUpRight className="size-3" aria-hidden />
                            ) : (
                                <ArrowDownRight
                                    className="size-3"
                                    aria-hidden
                                />
                            )}
                            {difference.direction === 'up'
                                ? 'Increased'
                                : 'Decreased'}
                            {difference.amount ? ` ${difference.amount}` : null}
                        </span>
                    ) : null}
                </span>
            </td>
        </tr>
    );
}
