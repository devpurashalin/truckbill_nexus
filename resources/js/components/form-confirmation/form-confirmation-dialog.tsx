import { AlertTriangle, ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { figureValue, isFigure, reviewHighlight } from './highlight';
import type { ReviewHighlight } from './highlight';
import type {
    ChangeReview,
    FieldReview,
    FieldReviewSection,
    FormConfirmationProps,
    FormConfirmationSectionTone,
    ReviewTone,
} from './types';

/** Above this many review values (or with any table) the dialog uses the wide two-column layout. */
const COMPACT_FIELD_LIMIT = 8;

const SIZE_CLASS: Record<NonNullable<FormConfirmationProps['size']>, string> = {
    compact: 'sm:max-w-md',
    standard: 'sm:max-w-lg',
    large: 'sm:max-w-3xl',
    extraWide: 'sm:max-w-5xl',
};

const SECTION_TONE_CLASS: Record<FormConfirmationSectionTone, string> = {
    business: 'rounded-md border border-[#2D8CFF]/20 bg-[#2D8CFF]/5 p-3',
    route: 'rounded-md border border-teal-500/20 bg-teal-500/5 p-3',
    financial: 'rounded-md border border-slate-200 bg-slate-50/80 p-3',
    success: 'rounded-md border border-emerald-500/25 bg-emerald-500/10 p-3',
    destructive: 'rounded-md border border-destructive/25 bg-destructive/5 p-3',
};

const REVIEW_TONE_CLASS: Record<ReviewTone, string> = {
    warning: 'rounded bg-amber-100 px-1.5 py-0.5 text-amber-900',
    danger: 'rounded bg-red-100 px-1.5 py-0.5 text-red-800',
    success: 'rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800',
    info: 'rounded bg-sky-100 px-1.5 py-0.5 text-sky-900',
};

const TOTAL_TONE_CLASS: Record<ReviewTone, string> = {
    warning: 'text-amber-700',
    danger: 'text-red-700',
    success: 'text-emerald-700',
    info: 'text-sky-800',
};

/** Explicit tone / bold wins; otherwise the global highlight rules (Rule 46) apply. */
function resolveHighlight(
    label: string,
    value: string,
    explicit: { tone?: ReviewTone; bold?: boolean },
): ReviewHighlight {
    if (explicit.tone || explicit.bold) {
        return { tone: explicit.tone, bold: explicit.bold };
    }

    return reviewHighlight(label, value);
}

function ReviewValue({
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

/** Increase / decrease of a changed figure; null when either side is not a number. */
function changeDirection(change: ChangeReview): 'up' | 'down' | null {
    const previous = figureValue(change.previous);
    const next = figureValue(change.next);
    if (previous === null || next === null || previous === next) {
        return null;
    }

    return next > previous ? 'up' : 'down';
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

function groupFieldsByKey(fields: FieldReview[]): FieldReviewSection[] {
    const map = new Map<string, FieldReview[]>();
    for (const field of fields) {
        const key = field.group?.trim() || 'Details';
        const bucket = map.get(key) ?? [];
        bucket.push(field);
        map.set(key, bucket);
    }
    return Array.from(map.entries()).map(([title, sectionFields]) => ({
        title,
        fields: sectionFields,
    }));
}

function displayValue(value: string): string {
    return value.trim() === '' ? '—' : value;
}

function ReviewFields({ fields }: { fields: FieldReview[] }) {
    const reviewed = fields.map((field) => ({
        field,
        highlight: resolveHighlight(field.label, field.value, field),
    }));
    const isTotal = (entry: (typeof reviewed)[number]) =>
        entry.field.emphasis === 'total' ||
        (entry.highlight.total === true && !entry.field.tone);
    const details = reviewed.filter((entry) => !isTotal(entry));
    const totals = reviewed.filter(isTotal);

    return (
        <>
            {details.length > 0 ? (
                <dl className="grid grid-cols-[minmax(7rem,40%)_1fr] gap-x-4 gap-y-2 text-sm">
                    {details.map(({ field, highlight }) => (
                        <div key={field.label} className="contents">
                            <dt className="text-muted-foreground">
                                {field.label}
                            </dt>
                            <dd className="break-words text-foreground">
                                <ReviewValue
                                    value={field.value}
                                    tone={highlight.tone}
                                    bold={highlight.bold}
                                />
                            </dd>
                        </div>
                    ))}
                </dl>
            ) : null}
            {totals.length > 0 ? (
                <dl
                    className="mt-3 space-y-1.5"
                    data-testid="confirmation-totals"
                >
                    {totals.map(({ field, highlight }) => (
                        <div
                            key={field.label}
                            className="flex items-baseline justify-between gap-4 rounded-md border border-slate-200 bg-white px-3 py-2"
                            data-review-total
                        >
                            <dt className="text-sm font-medium text-slate-600">
                                {field.label}
                            </dt>
                            <dd
                                className={cn(
                                    'text-lg font-bold text-foreground tabular-nums',
                                    highlight.tone &&
                                        TOTAL_TONE_CLASS[highlight.tone],
                                )}
                                data-review-tone={highlight.tone}
                            >
                                {displayValue(field.value)}
                            </dd>
                        </div>
                    ))}
                </dl>
            ) : null}
        </>
    );
}

function ReviewTable({
    headers,
    rows,
}: {
    headers: string[];
    rows: string[][];
}) {
    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] border-collapse text-left text-sm">
                <thead>
                    <tr className="border-b border-border text-muted-foreground">
                        {headers.map((header) => (
                            <th
                                key={header}
                                scope="col"
                                className="px-2 py-1.5 font-normal"
                            >
                                {header}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, index) => (
                        <tr
                            key={index}
                            className="border-b border-border/60 last:border-0"
                        >
                            {row.map((cell, cellIndex) => {
                                const highlight = reviewHighlight(
                                    headers[cellIndex] ?? '',
                                    cell,
                                );

                                return (
                                    <td
                                        key={cellIndex}
                                        className={cn(
                                            'px-2 py-1.5 align-top',
                                            isFigure(cell) && 'tabular-nums',
                                        )}
                                    >
                                        <ReviewValue
                                            value={cell}
                                            tone={highlight.tone}
                                            bold={highlight.bold}
                                        />
                                    </td>
                                );
                            })}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function ReviewSections({
    sections,
    wide,
}: {
    sections: FieldReviewSection[];
    wide: boolean;
}) {
    return (
        <div className={cn('grid gap-x-8 gap-y-5', wide && 'sm:grid-cols-2')}>
            {sections.map((section) => (
                <section
                    key={section.title}
                    aria-label={section.title}
                    className={cn(
                        'space-y-3',
                        section.layout === 'full' && 'sm:col-span-2',
                        section.tone
                            ? SECTION_TONE_CLASS[section.tone]
                            : undefined,
                    )}
                >
                    <h3 className="border-b border-border pb-1.5 text-sm font-semibold text-foreground">
                        {section.title}
                    </h3>
                    {section.table ? (
                        <ReviewTable
                            headers={section.table.headers}
                            rows={section.table.rows}
                        />
                    ) : null}
                    {section.fields && section.fields.length > 0 ? (
                        <ReviewFields fields={section.fields} />
                    ) : null}
                </section>
            ))}
        </div>
    );
}

function ChangesTable({ changes }: { changes: ChangeReview[] }) {
    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] border-collapse text-left text-sm">
                <thead>
                    <tr className="border-b border-border text-muted-foreground">
                        <th scope="col" className="px-2 py-1.5 font-normal">
                            Field
                        </th>
                        <th scope="col" className="px-2 py-1.5 font-normal">
                            Previous
                        </th>
                        <th scope="col" className="px-2 py-1.5 font-normal">
                            New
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
                                    className="px-2 pt-4 pb-1 text-left text-sm font-semibold text-foreground"
                                >
                                    {group.title}
                                </th>
                            </tr>
                        ) : null}
                        {group.changes.map((change) => (
                            <ChangeRow
                                key={`${group.title ?? ''}-${change.label}`}
                                change={change}
                            />
                        ))}
                    </tbody>
                ))}
            </table>
        </div>
    );
}

function ChangeRow({ change }: { change: ChangeReview }) {
    const direction = changeDirection(change);
    const figure = isFigure(change.next) || isFigure(change.previous);
    const nextHighlight = resolveHighlight(change.label, change.next, {
        tone: change.nextTone,
        bold: change.bold,
    });

    return (
        <tr
            className="border-b border-border/60 bg-amber-50/40 last:border-0"
            data-change-type={change.changeType}
            data-change-direction={direction ?? undefined}
        >
            <td className="border-l-2 border-amber-400 px-2 py-2 align-top">
                <span className="font-medium text-foreground">
                    {change.label}
                </span>
                <span
                    className={cn(
                        'ml-2 rounded px-1.5 py-0.5 text-[11px] font-semibold',
                        CHANGE_TYPE_CLASS[change.changeType],
                    )}
                >
                    {CHANGE_TYPE_LABEL[change.changeType]}
                </span>
            </td>
            <td
                className={cn(
                    'px-2 py-2 align-top text-muted-foreground',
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
            <td className="px-2 py-2 align-top">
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
                    {direction ? (
                        <span
                            className={cn(
                                'inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[11px] font-semibold',
                                direction === 'up'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-red-50 text-red-700',
                            )}
                        >
                            {direction === 'up' ? (
                                <ArrowUpRight className="size-3" aria-hidden />
                            ) : (
                                <ArrowDownRight
                                    className="size-3"
                                    aria-hidden
                                />
                            )}
                            {direction === 'up' ? 'Increased' : 'Decreased'}
                        </span>
                    ) : null}
                </span>
            </td>
        </tr>
    );
}

export function FormConfirmationDialog({
    open,
    onOpenChange,
    title,
    description,
    mode,
    fields = [],
    sections,
    changes = [],
    warnings = [],
    supplementarySections = [],
    remark,
    consequences = [],
    reason,
    processing = false,
    onConfirm,
    confirmLabel,
    onSecondaryConfirm,
    secondaryConfirmLabel,
    size,
    onCancel,
}: FormConfirmationProps) {
    const [reasonText, setReasonText] = useState('');
    const [reasonError, setReasonError] = useState<string | null>(null);

    useEffect(() => {
        if (!open) {
            setReasonText('');
            setReasonError(null);
        }
    }, [open]);

    const reviewSections = useMemo(
        () =>
            sections && sections.length > 0
                ? sections
                : fields.length > 0
                  ? groupFieldsByKey(fields)
                  : [],
        [fields, sections],
    );

    const wide = useMemo(() => {
        if (changes.length > 0) {
            return true;
        }
        const valueCount = reviewSections.reduce(
            (count, section) => count + (section.fields?.length ?? 0),
            0,
        );
        return (
            valueCount > COMPACT_FIELD_LIMIT ||
            reviewSections.some((section) => section.table)
        );
    }, [changes.length, reviewSections]);

    const resolvedConfirmLabel =
        confirmLabel ??
        (mode === 'destructive'
            ? 'Confirm delete'
            : mode === 'create'
              ? 'Confirm create'
              : 'Confirm save');
    const showSecondary =
        typeof onSecondaryConfirm === 'function' &&
        typeof secondaryConfirmLabel === 'string' &&
        secondaryConfirmLabel.trim() !== '';

    const confirm = () => {
        if (!reason) {
            onConfirm();
            return;
        }
        const trimmed = reasonText.trim();
        if (trimmed === '') {
            setReasonError(`${reason.label ?? 'Reason'} is required.`);
            return;
        }
        setReasonError(null);
        onConfirm(trimmed);
    };

    const showChanges = mode === 'edit' && changes.length > 0;

    const resolvedSize =
        size ?? (wide ? 'large' : changes.length === 0 ? 'standard' : 'large');

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className={cn(
                    'flex max-h-[88vh] w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden p-0 sm:w-full',
                    SIZE_CLASS[resolvedSize],
                )}
            >
                <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
                    <DialogTitle>{title}</DialogTitle>
                    {description ? (
                        <DialogDescription>{description}</DialogDescription>
                    ) : null}
                </DialogHeader>

                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
                    {mode === 'destructive' && consequences.length > 0 ? (
                        <div
                            className="flex gap-3 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm"
                            role="alert"
                        >
                            <AlertTriangle
                                className="mt-0.5 size-4 shrink-0 text-destructive"
                                aria-hidden
                            />
                            <ul className="list-disc space-y-1 pl-4 text-foreground">
                                {consequences.map((consequence) => (
                                    <li key={consequence}>{consequence}</li>
                                ))}
                            </ul>
                        </div>
                    ) : null}

                    {warnings.length > 0 ? (
                        <div
                            className="flex gap-3 rounded-md border border-amber-500/40 bg-amber-50 p-3 text-sm text-amber-900"
                            role="status"
                            data-testid="confirmation-warnings"
                        >
                            <AlertTriangle
                                className="mt-0.5 size-4 shrink-0 text-amber-600"
                                aria-hidden
                            />
                            <ul className="list-disc space-y-1 pl-4">
                                {warnings.map((warning) => (
                                    <li key={warning}>{warning}</li>
                                ))}
                            </ul>
                        </div>
                    ) : null}

                    {showChanges ? (
                        <ChangesTable changes={changes} />
                    ) : reviewSections.length > 0 ? (
                        <ReviewSections sections={reviewSections} wide={wide} />
                    ) : mode === 'edit' ? (
                        <p className="text-sm text-muted-foreground">
                            No field changes detected.
                        </p>
                    ) : null}

                    {showChanges && supplementarySections.length > 0 ? (
                        <ReviewSections
                            sections={supplementarySections}
                            wide={wide}
                        />
                    ) : null}

                    {mode === 'edit' && remark !== undefined ? (
                        <dl
                            className="rounded-md border border-sky-200 bg-sky-50/60 px-3 py-2 text-sm"
                            data-testid="confirmation-edit-remark"
                        >
                            <dt className="text-xs font-semibold tracking-wide text-sky-900 uppercase">
                                Edit Remark
                            </dt>
                            <dd className="mt-0.5 break-words text-foreground">
                                {displayValue(remark)}
                            </dd>
                        </dl>
                    ) : null}

                    {reason ? (
                        <div className="space-y-2">
                            <Label htmlFor="form-confirmation-reason" required>
                                {reason.label ?? 'Reason'}
                            </Label>
                            <textarea
                                id="form-confirmation-reason"
                                className="min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                value={reasonText}
                                maxLength={1000}
                                placeholder={reason.placeholder}
                                aria-invalid={
                                    Boolean(reasonError ?? reason.error) ||
                                    undefined
                                }
                                onChange={(event) =>
                                    setReasonText(event.target.value)
                                }
                                autoFocus
                            />
                            <InputError
                                message={
                                    reasonError ?? reason.error ?? undefined
                                }
                            />
                        </div>
                    ) : null}
                </div>

                <DialogFooter className="shrink-0 flex-col gap-2 border-t border-border bg-background px-6 py-4 sm:flex-row sm:justify-end">
                    <Button
                        type="button"
                        variant="outline"
                        disabled={processing}
                        onClick={() => {
                            onCancel?.();
                            onOpenChange(false);
                        }}
                    >
                        {mode === 'destructive' ? 'Cancel' : 'Back to edit'}
                    </Button>
                    {showSecondary ? (
                        <Button
                            type="button"
                            variant="secondary"
                            disabled={processing}
                            onClick={onSecondaryConfirm}
                        >
                            {processing ? 'Working…' : secondaryConfirmLabel}
                        </Button>
                    ) : null}
                    <Button
                        type="button"
                        variant={
                            mode === 'destructive' ? 'destructive' : 'primary'
                        }
                        disabled={processing}
                        onClick={confirm}
                    >
                        {processing ? 'Working…' : resolvedConfirmLabel}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
