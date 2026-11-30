import { BookOpenCheck, CalendarClock, Undo2 } from 'lucide-react';
import { ConfirmationDataTable } from '@/components/form-confirmation/confirmation-data-table';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationSummaryCards,
    FinancialValue,
} from '@/components/form-confirmation/confirmation-financials';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationNotice,
    ConfirmationSection,
    ConfirmationStatusChange,
    type ConfirmationInfoItem,
} from '@/components/form-confirmation/confirmation-layout';
import type { ConfirmationTone } from '@/components/form-confirmation/confirmation-theme';
import { formatDisplayDate } from '@/lib/dates';
import { formatAmount, formatQuantity } from '@/lib/display-format';

export type LedgerEntryReview = {
    ledger: string;
    narration: string | null;
    debit: number;
    credit: number;
};

type SubmitProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    processing: boolean;
    errors: string[];
};

const AMOUNT_TOLERANCE = 0.005;

/** Reads trimmed text values of an uncontrolled posting form for its review. */
export function formTextReader(form: HTMLFormElement) {
    const data = new FormData(form);

    return (name: string): string => {
        const value = data.get(name);

        return typeof value === 'string' ? value.trim() : '';
    };
}

export function ledgerTotals(entries: LedgerEntryReview[]) {
    const debit = entries.reduce((sum, entry) => sum + entry.debit, 0);
    const credit = entries.reduce((sum, entry) => sum + entry.credit, 0);
    const difference = Math.round((debit - credit) * 100) / 100;

    return {
        debit,
        credit,
        difference,
        balanced: Math.abs(difference) < AMOUNT_TOLERANCE,
    };
}

function LedgerEntriesTable({
    entries,
    testId,
}: {
    entries: LedgerEntryReview[];
    testId: string;
}) {
    const totals = ledgerTotals(entries);

    return (
        <ConfirmationDataTable
            testId={testId}
            caption="Ledger entries"
            rows={entries}
            rowKey={(_, index) => index.toString()}
            pageSize={8}
            columns={[
                {
                    key: 'ledger',
                    header: 'Ledger',
                    render: (row) => (
                        <span className="font-medium whitespace-nowrap">
                            {row.debit > 0 ? 'Dr' : 'Cr'} · {row.ledger}
                        </span>
                    ),
                },
                {
                    key: 'narration',
                    header: 'Narration',
                    render: (row) => row.narration || '—',
                },
                {
                    key: 'debit',
                    header: 'Debit',
                    align: 'right',
                    render: (row) =>
                        row.debit > 0 ? formatAmount(row.debit) : '—',
                },
                {
                    key: 'credit',
                    header: 'Credit',
                    align: 'right',
                    render: (row) =>
                        row.credit > 0 ? formatAmount(row.credit) : '—',
                },
            ]}
            footer={
                <tr>
                    <td className="px-2.5 py-1.5" colSpan={2}>
                        Total
                    </td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums">
                        {formatAmount(totals.debit)}
                    </td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums">
                        {formatAmount(totals.credit)}
                    </td>
                </tr>
            }
        />
    );
}

function BalanceSummary({ entries }: { entries: LedgerEntryReview[] }) {
    const totals = ledgerTotals(entries);

    return (
        <ConfirmationSummaryCards
            testId="voucher-balance-summary"
            items={[
                { label: 'Total Debit', value: totals.debit, role: 'total' },
                { label: 'Total Credit', value: totals.credit, role: 'total' },
                {
                    label: 'Difference',
                    value: Math.abs(totals.difference),
                    role: totals.balanced ? 'neutral' : 'deduction',
                    hint: totals.balanced
                        ? 'Balanced'
                        : totals.difference > 0
                          ? 'Debit exceeds Credit'
                          : 'Credit exceeds Debit',
                },
                {
                    label: 'Posting Amount',
                    value: totals.balanced ? totals.debit : null,
                    role: 'total',
                },
            ]}
        />
    );
}

const VOUCHER_TONE: Record<string, ConfirmationTone> = {
    payment: 'payment',
    receipt: 'payment',
    sales: 'invoice',
    purchase: 'invoice',
    credit_note: 'invoice',
    debit_note: 'invoice',
};

export type AccountingPostingReview = {
    title: string;
    /** Voucher type value (e.g. `payment`); selects the dialog tone. */
    voucherType: string;
    voucherTypeLabel: string;
    dateLabel: string;
    /** `null` when the server defaults the date to today. */
    date: string | null;
    narration: string | null;
    details?: ConfirmationInfoItem[];
    entries: LedgerEntryReview[];
    hasCircularLedger?: boolean;
    /** Zero-value postings (e.g. a zero-balance cutover) are allowed. */
    allowZeroAmount?: boolean;
    consequences: string[];
};

/** Double-entry posting review (vouchers, contra transfers, opening balances, cutover). */
export function AccountingPostingConfirmationDialog({
    review,
    onConfirm,
    ...submit
}: SubmitProps & {
    review: AccountingPostingReview | null;
    onConfirm: () => void;
}) {
    if (review === null) {
        return null;
    }
    const totals = ledgerTotals(review.entries);
    const missingAmount = !review.allowZeroAmount && totals.debit <= 0;
    const blocked =
        !totals.balanced || missingAmount || Boolean(review.hasCircularLedger);
    const tone = VOUCHER_TONE[review.voucherType] ?? 'adjustment';

    return (
        <ConfirmationDialog
            open={submit.open}
            onOpenChange={submit.onOpenChange}
            tone={tone}
            size="large"
            title={review.title}
            description="Back to Edit keeps every entered line."
            confirmLabel={
                review.voucherType === 'payment'
                    ? 'Confirm Payment'
                    : 'Confirm & Create'
            }
            processing={submit.processing}
            confirmDisabled={blocked}
            error={
                submit.errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The voucher"
                        outcome="posted"
                        errors={submit.errors}
                    />
                ) : undefined
            }
            onConfirm={onConfirm}
        >
            <ConfirmationSection
                title={review.voucherTypeLabel}
                icon={BookOpenCheck}
                tone="business"
            >
                <ConfirmationInfoGrid
                    columns={4}
                    items={[
                        {
                            label: review.dateLabel,
                            value: review.date
                                ? formatDisplayDate(review.date)
                                : 'Today',
                        },
                        {
                            label: 'Lines',
                            value: formatQuantity(review.entries.length),
                        },
                        ...(review.details ?? []),
                        {
                            label: 'Narration',
                            value: review.narration || null,
                            span: 'full',
                        },
                    ]}
                />
            </ConfirmationSection>
            {review.entries.length > 0 ? (
                <LedgerEntriesTable
                    entries={review.entries}
                    testId="voucher-ledger-review"
                />
            ) : null}
            <BalanceSummary entries={review.entries} />
            {blocked ? (
                <ConfirmationNotice
                    tone="danger"
                    title="This entry cannot be posted"
                    testId="voucher-unbalanced"
                    items={[
                        ...(!totals.balanced
                            ? [
                                  `Total Debit ${formatAmount(totals.debit)} and Total Credit ${formatAmount(totals.credit)} differ by ${formatAmount(Math.abs(totals.difference))}.`,
                              ]
                            : []),
                        ...(missingAmount
                            ? [
                                  'Enter at least one Debit and one Credit amount.',
                              ]
                            : []),
                        ...(review.hasCircularLedger
                            ? [
                                  'The same ledger cannot be both debited and credited.',
                              ]
                            : []),
                    ]}
                />
            ) : (
                <ConfirmationNotice
                    tone="info"
                    title="On confirmation"
                    items={review.consequences}
                />
            )}
        </ConfirmationDialog>
    );
}

export type VoucherReversalTarget = {
    voucherNumber: string;
    voucherTypeLabel: string;
    voucherDate: string | null;
    narration: string | null;
    entries: LedgerEntryReview[];
};

/** Controlled reversal of a posted voucher; previews the swapped reversal lines. */
export function AccountingVoucherReversalDialog({
    target,
    onConfirm,
    ...submit
}: SubmitProps & {
    target: VoucherReversalTarget;
    onConfirm: (reason: string) => void;
}) {
    const reversalEntries = target.entries.map((entry) => ({
        ledger: entry.ledger,
        narration: `Reversal of ${target.voucherNumber}`,
        debit: entry.credit,
        credit: entry.debit,
    }));
    const totals = ledgerTotals(target.entries);

    return (
        <ConfirmationDialog
            open={submit.open}
            onOpenChange={submit.onOpenChange}
            tone="cancel"
            size="large"
            title={`Reverse ${target.voucherTypeLabel} ${target.voucherNumber}`}
            description="A reversal cannot be undone."
            confirmLabel="Confirm Reversal"
            processing={submit.processing}
            error={
                submit.errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The voucher"
                        outcome="reversed"
                        errors={submit.errors}
                        hint={null}
                    />
                ) : undefined
            }
            reason={{
                label: 'Reversal Reason',
                placeholder: 'Mandatory audit reason for this reversal',
            }}
            onConfirm={(reason) => onConfirm(reason ?? '')}
        >
            <ConfirmationSection
                title="Original Voucher"
                icon={Undo2}
                tone="destructive"
            >
                <ConfirmationInfoGrid
                    columns={4}
                    items={[
                        { label: 'Voucher No.', value: target.voucherNumber },
                        { label: 'Type', value: target.voucherTypeLabel },
                        {
                            label: 'Voucher Date',
                            value: formatDisplayDate(target.voucherDate),
                        },
                        {
                            label: 'Amount Reversed',
                            value: (
                                <FinancialValue
                                    value={totals.debit}
                                    role="deduction"
                                />
                            ),
                        },
                        {
                            label: 'Narration',
                            value: target.narration || null,
                            span: 'full',
                        },
                    ]}
                />
                <ConfirmationStatusChange
                    current="Posted"
                    next="Reversed"
                    effectiveDate={formatDisplayDate(target.voucherDate)}
                />
            </ConfirmationSection>
            <LedgerEntriesTable
                entries={reversalEntries}
                testId="voucher-reversal-review"
            />
            <ConfirmationNotice
                tone="danger"
                title="Consequences"
                testId="confirmation-consequences"
                items={[
                    `A Journal dated ${formatDisplayDate(target.voucherDate)} posts the swapped lines; the original is marked Reversed permanently.`,
                    'Settled invoice allocations return to outstanding; closed periods refuse reversal.',
                ]}
            />
        </ConfirmationDialog>
    );
}

export type CatchUpReview = {
    fromDate: string;
    toDate: string;
    /** Preview counts; `null` when the range differs from the previewed range. */
    breakdown: Record<string, number> | null;
};

function humanize(key: string): string {
    return key
        .split('_')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
}

/** Idempotent catch-up posting of unposted operational events. */
export function AccountingCatchUpDialog({
    review,
    onConfirm,
    ...submit
}: SubmitProps & {
    review: CatchUpReview | null;
    onConfirm: () => void;
}) {
    if (review === null) {
        return null;
    }
    const rows = Object.entries(review.breakdown ?? {})
        .filter(([, count]) => count > 0)
        .map(([key, count]) => ({ label: humanize(key), count }));
    const total = rows.reduce((sum, row) => sum + row.count, 0);

    return (
        <ConfirmationDialog
            open={submit.open}
            onOpenChange={submit.onOpenChange}
            tone="adjustment"
            size="medium"
            title="Confirm Accounting Catch-up"
            confirmLabel="Confirm & Post Catch-up"
            processing={submit.processing}
            error={
                submit.errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The catch-up"
                        outcome="run"
                        errors={submit.errors}
                    />
                ) : undefined
            }
            onConfirm={onConfirm}
        >
            <ConfirmationSection title="Catch-up Range" icon={CalendarClock}>
                <ConfirmationInfoGrid
                    columns={3}
                    items={[
                        {
                            label: 'From Date',
                            value: formatDisplayDate(review.fromDate),
                        },
                        {
                            label: 'To Date',
                            value: formatDisplayDate(review.toDate),
                        },
                        {
                            label: 'Unposted Events',
                            value:
                                review.breakdown === null
                                    ? 'Determined on run'
                                    : formatQuantity(total),
                        },
                    ]}
                />
            </ConfirmationSection>
            {rows.length > 0 ? (
                <ConfirmationDataTable
                    testId="catch-up-breakdown"
                    rows={rows}
                    rowKey={(row) => row.label}
                    columns={[
                        {
                            key: 'event',
                            header: 'Operational Event',
                            render: (row) => row.label,
                        },
                        {
                            key: 'count',
                            header: 'Unposted',
                            align: 'right',
                            render: (row) => (
                                <FinancialValue
                                    value={row.count}
                                    format="quantity"
                                />
                            ),
                        },
                    ]}
                />
            ) : null}
            <ConfirmationNotice
                tone="info"
                title="On confirmation"
                items={[
                    'A voucher is posted for each unposted operational event in the range.',
                    'Events already posted are skipped, so re-running is safe.',
                ]}
            />
        </ConfirmationDialog>
    );
}
