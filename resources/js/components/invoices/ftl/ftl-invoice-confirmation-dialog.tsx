import type { Errors } from '@inertiajs/core';
import { FileText, IndianRupee, Truck } from 'lucide-react';
import type { ReactNode } from 'react';
import { ChangeComparisonTable } from '@/components/form-confirmation/change-comparison-table';
import { FinancialValue } from '@/components/form-confirmation/confirmation-financials';
import { ConfirmationDataTable } from '@/components/form-confirmation/confirmation-data-table';
import type { ConfirmationColumn } from '@/components/form-confirmation/confirmation-data-table';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationSection,
} from '@/components/form-confirmation/confirmation-layout';
import type { ChangeReview } from '@/components/form-confirmation/types';
import { errorMessages } from '@/components/form-confirmation/use-confirmation-visit';
import { formatDisplayDate } from '@/lib/dates';
import { formatAmount, formatKgAsMt } from '@/lib/display-format';
import { parseNumeric } from '@/lib/operational-weight';
import { cn } from '@/lib/utils';
import { ftlGstItems } from './ftl-invoice-summary';
import type {
    FtlBilty,
    FtlBiltyGroup,
    FtlCustomer,
    FtlInvoiceDetails,
    FtlPreviousState,
    FtlTotals,
} from './types';

/** Rows per page keeps the review inside the viewport at 1280×800 and 1366×768 (Rules §49). */
const BILTY_PAGE_SIZE = 5;

type SelectedBilty = FtlBilty & { group_label: string };

function selectedBilties(
    groups: FtlBiltyGroup[],
    selected: ReadonlySet<string>,
): SelectedBilty[] {
    return groups.flatMap((group) =>
        group.bilties
            .filter((bilty) => selected.has(bilty.id))
            .map((bilty) => ({ ...bilty, group_label: group.label })),
    );
}

function groupChips(rows: SelectedBilty[]) {
    const chips = new Map<string, { count: number; net: number }>();
    for (const row of rows) {
        const chip = chips.get(row.group_label) ?? { count: 0, net: 0 };
        chip.count += 1;
        chip.net += parseNumeric(row.net_amount) ?? 0;
        chips.set(row.group_label, chip);
    }

    return [...chips.entries()];
}

function supplyLabel(totals: FtlTotals): string {
    if (totals.supply_type === 'intra_state') {
        return 'Intra-state (CGST + SGST)';
    }
    if (totals.supply_type === 'inter_state') {
        return 'Inter-state (IGST)';
    }

    return 'GST not charged';
}

/** `compact` drops Truck and Route so the edit review fits beside the change comparison. */
function biltyColumns(
    canViewFreight: boolean,
    compact: boolean,
): ConfirmationColumn<SelectedBilty>[] {
    const columns: ConfirmationColumn<SelectedBilty>[] = [
        {
            key: 'memo',
            header: 'Memo / POD',
            render: (row) => (
                <span
                    className={cn(
                        'font-medium whitespace-nowrap',
                        row.memo_number === null && 'text-amber-700',
                    )}
                >
                    {row.group_label}
                </span>
            ),
        },
        {
            key: 'lr',
            header: 'Bilty No',
            render: (row) => (
                <span className="font-medium whitespace-nowrap">
                    {row.lr_number}
                    <span className="ml-1 text-xs text-muted-foreground">
                        {row.workflow_label}
                    </span>
                </span>
            ),
        },
        {
            key: 'date',
            header: 'Bilty Date',
            render: (row) => formatDisplayDate(row.lr_date),
        },
        ...(compact
            ? []
            : [
                  {
                      key: 'truck',
                      header: 'Truck No',
                      render: (row: SelectedBilty) => row.vehicle_number ?? '—',
                  },
                  {
                      key: 'route',
                      header: 'From → To',
                      render: (row: SelectedBilty) => (
                          <span className="whitespace-nowrap">
                              {row.from ?? '—'} → {row.to ?? '—'}
                          </span>
                      ),
                  },
              ]),
        {
            key: 'weight',
            header: 'Charged Weight',
            align: 'right',
            render: (row) => formatKgAsMt(row.charged_weight_kg),
        },
    ];

    if (canViewFreight) {
        columns.push({
            key: 'net',
            header: 'Net Billable',
            align: 'right',
            render: (row) => (
                <FinancialValue value={row.net_amount} role="customerFreight" />
            ),
        });
    }

    return columns;
}

function FinancialSummaryList({
    totals,
    canViewFreight,
}: {
    totals: FtlTotals;
    canViewFreight: boolean;
}) {
    const rows: {
        label: string;
        value: ReactNode;
        className?: string;
    }[] = [
        { label: 'Total Bilties', value: totals.bilty_count },
        {
            label: 'Charged Weight',
            value: formatKgAsMt(totals.charged_weight_kg),
        },
    ];

    if (canViewFreight) {
        rows.push(
            {
                label: 'Freight',
                value: (
                    <FinancialValue
                        value={totals.freight_total}
                        role="customerFreight"
                    />
                ),
            },
            {
                label: 'Additional Charges',
                value: formatAmount(totals.charges_total),
            },
            {
                label: 'Deductions',
                value: (
                    <FinancialValue
                        value={totals.deduction_total}
                        role="deduction"
                    />
                ),
            },
            {
                label: 'Taxable Amount',
                value: formatAmount(totals.taxable_total),
                className: 'font-semibold',
            },
            {
                label: 'GST %',
                value: (
                    <FinancialValue
                        value={totals.gst_rate_percent}
                        role="gst"
                        format="percent"
                    />
                ),
            },
            ...ftlGstItems(totals).map((item) => ({
                label: item.label,
                value: <FinancialValue value={item.value} role="gst" />,
            })),
            { label: 'Round Off', value: formatAmount(totals.round_off) },
        );
    }

    return (
        <div className="space-y-2">
            <dl className="grid gap-x-6 text-sm sm:grid-cols-2">
                {rows.map((row) => (
                    <div
                        key={row.label}
                        className="flex items-baseline justify-between gap-3 border-b border-border/60 py-1"
                    >
                        <dt className="text-muted-foreground">{row.label}</dt>
                        <dd
                            className={cn(
                                'text-right tabular-nums',
                                row.className,
                            )}
                        >
                            {row.value}
                        </dd>
                    </div>
                ))}
            </dl>
            {canViewFreight ? (
                <div
                    className="flex items-center justify-between gap-3 rounded-md border-2 border-[#2D8CFF] bg-[#2D8CFF]/5 px-3 py-2"
                    data-testid="ftl-confirmation-final-amount"
                >
                    <span className="text-sm font-semibold uppercase">
                        Final Invoice Amount
                    </span>
                    <span className="text-xl font-bold text-[#1F6FD1] tabular-nums">
                        {formatAmount(totals.invoice_total)}
                    </span>
                </div>
            ) : null}
        </div>
    );
}

function changeRow(
    label: string,
    previous: string,
    next: string,
    group?: string,
): ChangeReview[] {
    return previous === next
        ? []
        : [{ label, previous, next, changeType: 'modified', group }];
}

/** Field | Previous | Revised rows for an invoice revision; only changed values are listed. */
function revisionChanges(
    previous: FtlPreviousState,
    details: FtlInvoiceDetails,
    rows: SelectedBilty[],
    totals: FtlTotals,
    canViewFreight: boolean,
): ChangeReview[] {
    const previousIds = new Set(previous.bilties.map((bilty) => bilty.id));
    const nextIds = new Set(rows.map((row) => row.id));
    const added = rows.filter((row) => !previousIds.has(row.id));
    const removed = previous.bilties.filter((bilty) => !nextIds.has(bilty.id));
    const text = (value: string | null) => value?.trim() || '—';

    const changes: ChangeReview[] = [
        ...changeRow(
            'Invoice Date',
            formatDisplayDate(previous.invoice_date),
            formatDisplayDate(details.invoice_date),
            'Invoice',
        ),
        ...changeRow(
            'Due Date',
            formatDisplayDate(previous.due_date),
            formatDisplayDate(details.due_date || null),
            'Invoice',
        ),
        ...changeRow(
            'Remarks',
            text(previous.remark),
            text(details.remark),
            'Invoice',
        ),
        ...changeRow(
            'Bilties',
            String(previous.totals.bilty_count),
            String(rows.length),
            'Bilties',
        ),
    ];

    if (added.length > 0) {
        changes.push({
            label: `Added (${added.length})`,
            previous: '—',
            next: added.map((row) => row.lr_number).join(', '),
            changeType: 'added',
            group: 'Bilties',
        });
    }
    if (removed.length > 0) {
        changes.push({
            label: `Removed (${removed.length})`,
            previous: removed.map((bilty) => bilty.lr_number).join(', '),
            next: '—',
            changeType: 'removed',
            group: 'Bilties',
        });
    }

    if (canViewFreight) {
        const money: [string, string | null, string | null][] = [
            ['Freight', previous.totals.freight_total, totals.freight_total],
            [
                'Additional Charges',
                previous.totals.charges_total,
                totals.charges_total,
            ],
            [
                'Deductions',
                previous.totals.deduction_total,
                totals.deduction_total,
            ],
            [
                'Taxable Amount',
                previous.totals.taxable_total,
                totals.taxable_total,
            ],
            ['GST', previous.totals.gst_amount, totals.gst_amount],
            [
                'Final Invoice Amount',
                previous.totals.invoice_total,
                totals.invoice_total,
            ],
        ];
        for (const [label, before, after] of money) {
            changes.push(
                ...changeRow(
                    label,
                    formatAmount(before),
                    formatAmount(after),
                    'Financial Difference',
                ),
            );
        }
    }

    return changes;
}

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    mode: 'create' | 'edit';
    customer: FtlCustomer;
    details: FtlInvoiceDetails;
    groups: FtlBiltyGroup[];
    selected: ReadonlySet<string>;
    totals: FtlTotals;
    previous: FtlPreviousState | null;
    canViewFreight: boolean;
    processing: boolean;
    errors: Errors;
    onConfirm: (editRemark?: string) => void;
};

/**
 * Invoice confirmation (Rules §49, invoice tone): invoice information, the selected Bilties in
 * Memo / POD order with NO POD last, and the server-calculated financial summary. Edits add the
 * Previous | Revised comparison and a mandatory Edit Remark.
 */
export function FtlInvoiceConfirmationDialog({
    open,
    onOpenChange,
    mode,
    customer,
    details,
    groups,
    selected,
    totals,
    previous,
    canViewFreight,
    processing,
    errors,
    onConfirm,
}: Props) {
    const rows = selectedBilties(groups, selected);
    const isEdit = mode === 'edit';
    const messages = errorMessages(errors);
    const changes =
        isEdit && previous
            ? revisionChanges(previous, details, rows, totals, canViewFreight)
            : [];

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone="invoice"
            size={isEdit ? 'fullscreen' : 'xl'}
            title={isEdit ? 'Confirm Invoice Changes' : 'Confirm Invoice'}
            description={`${customer.name} · ${rows.length} ${rows.length === 1 ? 'Bilty' : 'Bilties'}`}
            confirmLabel={
                isEdit ? 'Confirm & Update Invoice' : 'Confirm & Create Invoice'
            }
            dismissLabel="Back to Edit"
            processing={processing}
            onConfirm={onConfirm}
            reason={
                isEdit
                    ? {
                          label: 'Edit Remark',
                          placeholder: 'Why is this invoice being revised?',
                          error: errors.edit_remark ?? null,
                      }
                    : undefined
            }
            error={
                messages.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The invoice"
                        outcome={isEdit ? 'updated' : 'created'}
                        errors={messages}
                    />
                ) : undefined
            }
        >
            <div className="space-y-3" data-testid="ftl-invoice-confirmation">
                <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                    <ConfirmationSection
                        title="Invoice Information"
                        icon={FileText}
                        tone="business"
                    >
                        <ConfirmationInfoGrid
                            columns={3}
                            items={[
                                {
                                    label: 'Invoice Number',
                                    value: details.invoice_number,
                                },
                                {
                                    label: 'Invoice Date',
                                    value: formatDisplayDate(
                                        details.invoice_date,
                                    ),
                                },
                                { label: 'Customer', value: customer.name },
                                {
                                    label: 'Customer GSTIN',
                                    value: customer.gstin ?? '',
                                },
                                {
                                    label: 'Due Date',
                                    value: details.due_date
                                        ? formatDisplayDate(details.due_date)
                                        : 'As per credit days',
                                },
                                {
                                    label: 'Supply',
                                    value: supplyLabel(totals),
                                },
                                {
                                    label: 'Billing Address',
                                    value:
                                        [
                                            customer.address,
                                            customer.city,
                                            customer.state,
                                        ]
                                            .filter(Boolean)
                                            .join(', ') || '',
                                    span: 'full',
                                },
                                details.remark.trim() !== ''
                                    ? {
                                          label: 'Remarks',
                                          value: details.remark,
                                          span: 'full',
                                      }
                                    : { label: 'Remarks', value: null },
                            ]}
                        />
                    </ConfirmationSection>
                    <ConfirmationSection
                        title="Financial Summary"
                        icon={IndianRupee}
                        tone="financial"
                    >
                        <FinancialSummaryList
                            totals={totals}
                            canViewFreight={canViewFreight}
                        />
                    </ConfirmationSection>
                </div>
                <div
                    className={cn(
                        'grid gap-3',
                        isEdit && 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]',
                    )}
                >
                    <ConfirmationSection
                        title="Selected Bilties"
                        icon={Truck}
                        tone="route"
                    >
                        <ul
                            className="flex flex-wrap gap-1.5 text-xs"
                            aria-label="Bilties by Memo / POD"
                        >
                            {groupChips(rows).map(([label, chip]) => (
                                <li
                                    key={label}
                                    className={cn(
                                        'rounded-full border px-2 py-0.5',
                                        label === 'NO POD'
                                            ? 'border-amber-300 bg-amber-50 text-amber-900'
                                            : 'border-border bg-background',
                                    )}
                                >
                                    <span className="font-semibold">
                                        {label === 'NO POD'
                                            ? 'NO POD'
                                            : `Memo ${label}`}
                                    </span>{' '}
                                    · {chip.count}{' '}
                                    {chip.count === 1 ? 'Bilty' : 'Bilties'}
                                    {canViewFreight
                                        ? ` · ${formatAmount(chip.net)}`
                                        : ''}
                                </li>
                            ))}
                        </ul>
                        <ConfirmationDataTable
                            columns={biltyColumns(canViewFreight, isEdit)}
                            rows={rows}
                            rowKey={(row) => row.id}
                            pageSize={BILTY_PAGE_SIZE}
                            caption="Selected Bilties"
                            testId="ftl-confirmation-bilties"
                        />
                    </ConfirmationSection>
                    {isEdit ? (
                        <ConfirmationSection title="Changes" tone="warning">
                            {changes.length > 0 ? (
                                <ChangeComparisonTable changes={changes} />
                            ) : (
                                <p className="text-sm text-muted-foreground">
                                    No changes to the invoice values.
                                </p>
                            )}
                        </ConfirmationSection>
                    ) : null}
                </div>
            </div>
        </ConfirmationDialog>
    );
}
