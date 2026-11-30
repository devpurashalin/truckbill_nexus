import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import { ChangeComparisonTable } from './change-comparison-table';
import { ConfirmationDataTable } from './confirmation-data-table';
import { ConfirmationDialog } from './confirmation-dialog';
import {
    ConfirmationEditRemark,
    ConfirmationNotice,
} from './confirmation-layout';
import {
    CONFIRMATION_SECTION_TONE_CLASS,
    type ConfirmationSize,
    type ConfirmationTone,
} from './confirmation-theme';
import { isFigure, reviewHighlight } from './highlight';
import { displayValue, resolveHighlight, ReviewValue } from './review-value';
import type {
    FieldReview,
    FieldReviewSection,
    FieldReviewTable,
    FormConfirmationMode,
    FormConfirmationProps,
    FormConfirmationSize,
    ReviewTone,
} from './types';

/** Above this many review values (or with any table) the dialog uses the wide two-column layout. */
const COMPACT_FIELD_LIMIT = 8;

const LEGACY_SIZE: Record<FormConfirmationSize, ConfirmationSize> = {
    compact: 'compact',
    standard: 'medium',
    medium: 'medium',
    large: 'large',
    extraWide: 'xl',
    xl: 'xl',
    fullscreen: 'fullscreen',
};

const MODE_TONE: Record<FormConfirmationMode, ConfirmationTone> = {
    create: 'create',
    edit: 'update',
    destructive: 'delete',
};

const MODE_CONFIRM_LABEL: Record<FormConfirmationMode, string> = {
    create: 'Confirm create',
    edit: 'Confirm save',
    destructive: 'Confirm delete',
};

const TOTAL_TONE_CLASS: Record<ReviewTone, string> = {
    warning: 'text-amber-700',
    danger: 'text-red-700',
    success: 'text-emerald-700',
    info: 'text-sky-800',
};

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
                            className="flex items-baseline justify-between gap-4 rounded-md border border-slate-200 bg-white px-3 py-2 dark:border-border dark:bg-card"
                            data-review-total
                        >
                            <dt className="text-sm font-medium text-slate-600 dark:text-muted-foreground">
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

function ReviewTable({ table }: { table: FieldReviewTable }) {
    return (
        <ConfirmationDataTable
            columns={table.headers.map((header, cellIndex) => ({
                key: `${header}-${cellIndex}`,
                header,
                render: (row: string[]) => {
                    const cell = row[cellIndex] ?? '';
                    const highlight = reviewHighlight(header, cell);

                    return (
                        <span className={cn(isFigure(cell) && 'tabular-nums')}>
                            <ReviewValue
                                value={cell}
                                tone={highlight.tone}
                                bold={highlight.bold}
                            />
                        </span>
                    );
                },
            }))}
            rows={table.rows}
            rowKey={(_row, index) => String(index)}
        />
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
                        section.tone &&
                            cn(
                                'rounded-md border p-3',
                                CONFIRMATION_SECTION_TONE_CLASS[section.tone],
                            ),
                    )}
                >
                    <h3 className="border-b border-border pb-1.5 text-sm font-semibold text-foreground">
                        {section.title}
                    </h3>
                    {section.table ? (
                        <ReviewTable table={section.table} />
                    ) : null}
                    {section.fields && section.fields.length > 0 ? (
                        <ReviewFields fields={section.fields} />
                    ) : null}
                </section>
            ))}
        </div>
    );
}

/**
 * Generic field / section / change review rendered inside the shared `ConfirmationDialog`.
 * Operations being redesigned (Rules §49) render their own layout in `ConfirmationDialog` instead.
 */
export function FormConfirmationDialog({
    open,
    onOpenChange,
    title,
    description,
    mode,
    tone,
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

    const showSecondary =
        typeof onSecondaryConfirm === 'function' &&
        typeof secondaryConfirmLabel === 'string' &&
        secondaryConfirmLabel.trim() !== '';
    const showChanges = mode === 'edit' && changes.length > 0;
    const resolvedSize: ConfirmationSize = size
        ? LEGACY_SIZE[size]
        : wide
          ? 'large'
          : 'medium';

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone={tone ?? MODE_TONE[mode]}
            size={resolvedSize}
            title={title}
            description={description}
            processing={processing}
            reason={reason}
            onConfirm={onConfirm}
            onDismiss={onCancel}
            confirmLabel={confirmLabel ?? MODE_CONFIRM_LABEL[mode]}
            dismissLabel={mode === 'destructive' ? 'Cancel' : 'Back to edit'}
            secondaryAction={
                showSecondary
                    ? {
                          label: secondaryConfirmLabel,
                          onClick: onSecondaryConfirm,
                      }
                    : undefined
            }
        >
            {mode === 'destructive' && consequences.length > 0 ? (
                <ConfirmationNotice tone="danger" items={consequences} />
            ) : null}

            {warnings.length > 0 ? (
                <ConfirmationNotice
                    tone="warning"
                    items={warnings}
                    testId="confirmation-warnings"
                />
            ) : null}

            {showChanges ? (
                <ChangeComparisonTable changes={changes} />
            ) : reviewSections.length > 0 ? (
                <ReviewSections sections={reviewSections} wide={wide} />
            ) : mode === 'edit' ? (
                <p className="text-sm text-muted-foreground">
                    No field changes detected.
                </p>
            ) : null}

            {showChanges && supplementarySections.length > 0 ? (
                <ReviewSections sections={supplementarySections} wide={wide} />
            ) : null}

            {mode === 'edit' && remark !== undefined ? (
                <ConfirmationEditRemark remark={remark} />
            ) : null}
        </ConfirmationDialog>
    );
}
