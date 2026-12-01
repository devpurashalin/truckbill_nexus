import { Fuel, Receipt, UserRound, Wallet } from 'lucide-react';
import { useState } from 'react';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
import { ConfirmationDataTable } from '@/components/form-confirmation/confirmation-data-table';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationSummaryCards,
    FinancialValue,
    type ConfirmationSummaryItem,
} from '@/components/form-confirmation/confirmation-financials';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationNotice,
    ConfirmationSection,
} from '@/components/form-confirmation/confirmation-layout';
import type { ConfirmationTone } from '@/components/form-confirmation/confirmation-theme';
import type { FinancialRole } from '@/components/form-confirmation/financial-role';
import {
    errorMessages,
    useConfirmationVisit,
} from '@/components/form-confirmation/use-confirmation-visit';
import { formatDisplayDate } from '@/lib/dates';
import { formatAmount, formatRate } from '@/lib/display-format';
import { parseNumeric } from '@/lib/operational-weight';
import {
    formatKm,
    formatLitres,
    formValues,
    optionName,
    OwnFleetTripSubjectSection,
    type OwnFleetTripSubject,
} from './ownfleet-trip-confirmation-shared';

type Option = { id: string; name: string };

/** Money arithmetic in paise so previews never drift from the 2-decimal server figures. */
function toPaise(value: string | number | null | undefined): number {
    return Math.round((parseNumeric(value) ?? 0) * 100);
}

function fromPaise(paise: number): number {
    return paise / 100;
}

function closeHandler(onClose: () => void) {
    return (open: boolean) => {
        if (!open) {
            onClose();
        }
    };
}

/* ------------------------------------------------------------------ */
/* Trip expense create / delete                                        */
/* ------------------------------------------------------------------ */

/** Trip totals from the server; null figures are hidden from No-Freight viewers. */
export type TripExpenseTotals = {
    total_expenses: string | null;
    trip_profit: string | null;
    planned_diesel_amount?: string | null;
};

export type TripExpenseOptions = {
    expense_categories: Option[];
    payment_modes: Option[];
    bank_cash_accounts: Option[];
    vendors?: Option[];
};

type ExpenseKind = 'diesel' | 'fastag' | 'general';

const EXPENSE_LABEL: Record<ExpenseKind, string> = {
    diesel: 'Diesel Expense',
    fastag: 'FASTag / Toll Expense',
    general: 'Trip Expense',
};

function expenseKind(isDiesel: boolean, category: string | null): ExpenseKind {
    if (isDiesel) {
        return 'diesel';
    }

    return /fastag|\btoll\b/i.test(category ?? '') ? 'fastag' : 'general';
}

function expenseImpactItems(
    amountPaise: number,
    totals: TripExpenseTotals,
    canViewFreight: boolean,
    direction: 1 | -1,
): ConfirmationSummaryItem[] {
    if (
        !canViewFreight ||
        totals.total_expenses === null ||
        totals.trip_profit === null
    ) {
        return [];
    }

    return [
        {
            label: 'Trip Expenses After',
            value: fromPaise(
                toPaise(totals.total_expenses) + direction * amountPaise,
            ),
            hint: `Now ${formatAmount(totals.total_expenses)}`,
        },
        {
            label: 'Trip Profit After',
            value: fromPaise(
                toPaise(totals.trip_profit) - direction * amountPaise,
            ),
            role: 'profitLoss',
            hint: `Now ${formatAmount(totals.trip_profit)}`,
        },
    ];
}

/** Diesel, FASTag / Toll or general Trip expense create confirmation from the captured form values. Mounted only while open. */
export function OwnFleetExpenseConfirmDialog({
    form,
    subject,
    options,
    totals,
    canViewFreight,
    onSuccess,
    onClose,
}: {
    form: HTMLFormElement;
    subject: OwnFleetTripSubject;
    options: TripExpenseOptions;
    totals: TripExpenseTotals;
    canViewFreight: boolean;
    onSuccess: () => void;
    onClose: () => void;
}) {
    const [values] = useState(() => formValues(form));
    const { processing, errors, submit } = useConfirmationVisit();
    const failures = errorMessages(errors);
    const isDiesel = values.is_diesel === '1';
    const isCredit = values.is_credit_payable === '1';
    const category = optionName(
        options.expense_categories,
        values.expense_category_id,
    );
    const kind = expenseKind(isDiesel, category);
    const vendor = optionName(options.vendors, values.vendor_party_id);
    const account = optionName(
        options.bank_cash_accounts,
        values.paid_from_bank_cash_account_id,
    );
    const amountPaise = isDiesel
        ? Math.round(
              (parseNumeric(values.diesel_litres) ?? 0) *
                  (parseNumeric(values.diesel_rate_per_litre) ?? 0) *
                  100,
          )
        : toPaise(values.amount);
    const plannedQuantity = parseNumeric(values.planned_diesel_quantity);
    const plannedRate = parseNumeric(values.planned_diesel_rate);

    const summary: ConfirmationSummaryItem[] = [
        {
            label: isDiesel
                ? 'Diesel Amount (Litres × Rate)'
                : 'Expense Amount',
            value: fromPaise(amountPaise),
            role: 'total',
            hint: 'Actual expense',
        },
        ...(isDiesel && canViewFreight && totals.planned_diesel_amount
            ? [
                  {
                      label: 'Planned Diesel Budget',
                      value: totals.planned_diesel_amount,
                      hint: 'Planned — not an expense',
                  },
              ]
            : []),
        ...expenseImpactItems(amountPaise, totals, canViewFreight, 1),
    ];

    return (
        <ConfirmationDialog
            open
            onOpenChange={closeHandler(onClose)}
            tone="create"
            size="large"
            title={`Record ${EXPENSE_LABEL[kind]}?`}
            description="Review the expense before it is recorded against this Trip."
            confirmLabel={`Record ${EXPENSE_LABEL[kind]}`}
            processing={processing}
            error={
                failures.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The expense"
                        errors={failures}
                    />
                ) : undefined
            }
            onConfirm={() =>
                submit('post', form.getAttribute('action') ?? '', values, {
                    onSuccess: () => {
                        onSuccess();
                        onClose();
                    },
                })
            }
        >
            <div
                className="grid gap-3 lg:grid-cols-2"
                data-testid={`ownfleet-expense-confirmation-${kind}`}
            >
                <OwnFleetTripSubjectSection subject={subject} columns={2} />
                <ConfirmationSection
                    title="Expense"
                    icon={Receipt}
                    tone="financial"
                    aside={
                        isCredit ? (
                            <ConfirmationBadge tone="warning">
                                Credit Payable
                            </ConfirmationBadge>
                        ) : null
                    }
                >
                    <ConfirmationInfoGrid
                        columns={2}
                        items={[
                            { label: 'Category', value: category ?? '—' },
                            {
                                label: 'Expense Date',
                                value: formatDisplayDate(values.expense_date),
                            },
                            {
                                label: 'Payment Mode',
                                value:
                                    optionName(
                                        options.payment_modes,
                                        values.payment_mode_id,
                                    ) ?? '—',
                            },
                            {
                                label: 'Bank / Cash Account',
                                value: account ?? '—',
                            },
                            {
                                label: isDiesel ? 'Fuel Pump' : 'Vendor',
                                value: options.vendors ? (vendor ?? '—') : null,
                            },
                            {
                                label: 'Remarks',
                                value: values.remarks || '—',
                                span: 'full',
                            },
                        ]}
                    />
                </ConfirmationSection>
            </div>
            {isDiesel ? (
                <ConfirmationSection title="Diesel Fill" icon={Fuel}>
                    <ConfirmationInfoGrid
                        columns={4}
                        items={[
                            {
                                label: 'Fuel Quantity',
                                value: formatLitres(values.diesel_litres),
                            },
                            {
                                label: 'Rate / Litre',
                                value: (
                                    <FinancialValue
                                        value={values.diesel_rate_per_litre}
                                        role="rate"
                                        format="rate"
                                    />
                                ),
                            },
                            {
                                label: 'Odometer',
                                value: formatKm(values.diesel_odometer) ?? '—',
                            },
                            {
                                label: 'Expected (Planned)',
                                value:
                                    plannedQuantity !== null
                                        ? `${formatLitres(plannedQuantity)}${
                                              plannedRate !== null
                                                  ? ` @ ${formatRate(plannedRate)}`
                                                  : ''
                                          }`
                                        : '—',
                            },
                        ]}
                    />
                </ConfirmationSection>
            ) : null}
            <ConfirmationSummaryCards
                items={summary}
                testId="ownfleet-expense-summary"
            />
            {isCredit ? (
                <ConfirmationNotice
                    tone="warning"
                    items={[
                        `Recorded as a credit payable to ${vendor ?? 'the vendor'}; settle it later under Credit vendor payables.`,
                    ]}
                />
            ) : null}
        </ConfirmationDialog>
    );
}

export type TripExpenseRow = {
    id: string;
    /** DD-MM-YYYY */
    expense_date: string | null;
    category_name: string | null;
    /** Null when the viewer may not see freight. */
    amount: string | null;
    is_diesel: boolean;
    diesel_litres: string | null;
    diesel_rate_per_litre?: string | null;
    diesel_odometer?: string | null;
    remarks: string | null;
    payment_mode?: string | null;
    vendor_name?: string | null;
    is_credit_payable?: boolean;
    settled_at?: string | null;
};

/** Remove a Trip expense with its financial impact (Rules §49). Mounted only while open. */
export function OwnFleetExpenseRemoveDialog({
    expense,
    subject,
    url,
    totals,
    canViewFreight,
    onClose,
}: {
    expense: TripExpenseRow;
    subject: OwnFleetTripSubject;
    url: string;
    totals: TripExpenseTotals;
    canViewFreight: boolean;
    onClose: () => void;
}) {
    const { processing, errors, submit } = useConfirmationVisit();
    const failures = errorMessages(errors);
    const settled = Boolean(expense.is_credit_payable && expense.settled_at);
    const amountPaise = toPaise(expense.amount);
    const kind = expenseKind(expense.is_diesel, expense.category_name);

    return (
        <ConfirmationDialog
            open
            onOpenChange={closeHandler(onClose)}
            tone="delete"
            size="medium"
            title={`Remove ${EXPENSE_LABEL[kind]}?`}
            description="Review the expense and its effect on Trip profitability."
            confirmLabel={`Remove ${EXPENSE_LABEL[kind]}`}
            processing={processing}
            confirmDisabled={settled}
            error={
                failures.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The expense"
                        outcome="removed"
                        errors={failures}
                        hint={null}
                    />
                ) : undefined
            }
            onConfirm={() => submit('delete', url, {}, { onSuccess: onClose })}
        >
            <div data-testid="ownfleet-expense-remove-confirmation">
                <OwnFleetTripSubjectSection
                    subject={subject}
                    tone="destructive"
                    columns={4}
                />
            </div>
            <ConfirmationSection title="Expense" icon={Receipt}>
                <ConfirmationInfoGrid
                    columns={4}
                    items={[
                        { label: 'Category', value: expense.category_name },
                        { label: 'Expense Date', value: expense.expense_date },
                        {
                            label: 'Amount',
                            value:
                                expense.amount !== null ? (
                                    <FinancialValue
                                        value={expense.amount}
                                        role="deduction"
                                    />
                                ) : null,
                        },
                        { label: 'Payment Mode', value: expense.payment_mode },
                        { label: 'Vendor', value: expense.vendor_name },
                        {
                            label: 'Fuel Quantity',
                            value: expense.is_diesel
                                ? formatLitres(expense.diesel_litres)
                                : null,
                        },
                        {
                            label: 'Odometer',
                            value: formatKm(expense.diesel_odometer),
                        },
                        { label: 'Remarks', value: expense.remarks },
                    ]}
                />
            </ConfirmationSection>
            <ConfirmationSummaryCards
                items={expenseImpactItems(
                    amountPaise,
                    totals,
                    canViewFreight && expense.amount !== null,
                    -1,
                )}
                testId="ownfleet-expense-remove-impact"
            />
            {settled ? (
                <ConfirmationNotice
                    tone="danger"
                    title="Settled vendor expense"
                    items={[
                        'This credit expense is already settled with the vendor and cannot be removed.',
                    ]}
                />
            ) : (
                <ConfirmationNotice
                    tone="danger"
                    title="Consequences"
                    testId="ownfleet-expense-remove-consequences"
                    items={[
                        'The expense is removed from the Trip; the removal is kept in the audit history.',
                        'Its accounting entries are reversed when Accounting is active.',
                        ...(expense.is_diesel && expense.diesel_litres
                            ? [
                                  `Actual diesel for the Trip reduces by ${formatLitres(expense.diesel_litres)}.`,
                              ]
                            : []),
                    ]}
                />
            )}
        </ConfirmationDialog>
    );
}

/* ------------------------------------------------------------------ */
/* Driver advance, expense settlement and cash recovery                */
/* ------------------------------------------------------------------ */

/** Trip driver balance from the server (`advances − (settlements + recoveries)`). */
export type DriverTripBalance = {
    planned_advance: string | null;
    advances: string | null;
    settlements: string | null;
    recoveries: string | null;
    net_balance: string | null;
};

type DriverEntryType = 'advance' | 'settlement' | 'recovery';

const DRIVER_ENTRY: Record<
    DriverEntryType,
    {
        tone: ConfirmationTone;
        title: string;
        confirmLabel: string;
        label: string;
        description: string;
    }
> = {
    advance: {
        tone: 'payment',
        title: 'Confirm Driver Advance',
        confirmLabel: 'Confirm Payment',
        label: 'Advance Paid',
        description: 'Cash or bank advance paid to the driver for this Trip.',
    },
    settlement: {
        tone: 'adjustment',
        title: 'Confirm Driver Expense Settlement',
        confirmLabel: 'Confirm Settlement',
        label: 'Expense Settlement',
        description:
            'Trip expenses the driver paid, adjusted against the advance.',
    },
    recovery: {
        tone: 'payment',
        title: 'Confirm Driver Cash Recovery',
        confirmLabel: 'Confirm Recovery',
        label: 'Cash Recovery',
        description: 'Unspent advance returned by the driver.',
    },
};

const PAYMENT_MODE_LABEL: Record<string, string> = {
    cash: 'Cash',
    bank: 'Bank',
    adjustment: 'Adjustment',
};

type BalanceLine = {
    key: 'advances' | 'settlements' | 'recoveries';
    label: string;
    entry: DriverEntryType;
    role: FinancialRole;
};

const BALANCE_LINES: BalanceLine[] = [
    {
        key: 'advances',
        label: 'Advances Paid',
        entry: 'advance',
        role: 'payment',
    },
    {
        key: 'settlements',
        label: 'Expenses Settled',
        entry: 'settlement',
        role: 'neutral',
    },
    {
        key: 'recoveries',
        label: 'Cash Recovered',
        entry: 'recovery',
        role: 'deduction',
    },
];

type BalanceRow = {
    label: string;
    current: number;
    change: number;
    after: number;
    role: FinancialRole;
};

/** Projects the server's Trip driver balance with this entry, using the same formula. */
function projectDriverBalance(
    balance: DriverTripBalance,
    entryType: DriverEntryType,
    amountPaise: number,
): { rows: BalanceRow[]; netAfter: number } {
    const rows = BALANCE_LINES.map((line) => {
        const current = toPaise(balance[line.key]);
        const change = line.entry === entryType ? amountPaise : 0;

        return {
            label: line.label,
            current: fromPaise(current),
            change: fromPaise(change),
            after: fromPaise(current + change),
            role: line.role,
        };
    });
    const [advances, settlements, recoveries] = rows.map((row) =>
        toPaise(row.after),
    );
    const netAfter = fromPaise(advances - (settlements + recoveries));

    return {
        rows: [
            ...rows,
            {
                label: 'Net Driver Balance',
                current: fromPaise(toPaise(balance.net_balance)),
                change: fromPaise(
                    entryType === 'advance' ? amountPaise : -amountPaise,
                ),
                after: netAfter,
                role: 'signed',
            },
        ],
        netAfter,
    };
}

function finalPosition(netAfter: number): ConfirmationSummaryItem {
    if (netAfter > 0) {
        return {
            label: 'Receivable from Driver',
            value: netAfter,
            role: 'outstanding',
            hint: 'Advance not yet settled or recovered',
        };
    }
    if (netAfter < 0) {
        return {
            label: 'Payable to Driver',
            value: Math.abs(netAfter),
            role: 'netPayable',
            hint: 'Driver spent more than the advance',
        };
    }

    return {
        label: 'Driver Balance',
        value: 0,
        hint: 'Fully settled',
    };
}

/** Driver advance, expense settlement or cash recovery with the projected Trip driver settlement. Mounted only while open. */
export function OwnFleetDriverEntryDialog({
    form,
    subject,
    drivers,
    bankCashAccounts,
    balance,
    onSuccess,
    onClose,
}: {
    form: HTMLFormElement;
    subject: OwnFleetTripSubject;
    drivers: Option[];
    bankCashAccounts: Option[];
    balance: DriverTripBalance | null;
    onSuccess: () => void;
    onClose: () => void;
}) {
    const [values] = useState(() => formValues(form));
    const { processing, errors, submit } = useConfirmationVisit();
    const failures = errorMessages(errors);
    const entryType = (
        values.entry_type in DRIVER_ENTRY ? values.entry_type : 'advance'
    ) as DriverEntryType;
    const meta = DRIVER_ENTRY[entryType];
    const amountPaise = toPaise(values.amount);
    const projection = balance
        ? projectDriverBalance(balance, entryType, amountPaise)
        : null;

    return (
        <ConfirmationDialog
            open
            onOpenChange={closeHandler(onClose)}
            tone={meta.tone}
            size="large"
            title={meta.title}
            description={meta.description}
            confirmLabel={meta.confirmLabel}
            processing={processing}
            error={
                failures.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The driver entry"
                        outcome="recorded"
                        errors={failures}
                    />
                ) : undefined
            }
            onConfirm={() =>
                submit('post', form.getAttribute('action') ?? '', values, {
                    onSuccess: () => {
                        onSuccess();
                        onClose();
                    },
                })
            }
        >
            <div
                className="grid gap-3 lg:grid-cols-2"
                data-testid={`ownfleet-driver-entry-confirmation-${entryType}`}
            >
                <OwnFleetTripSubjectSection subject={subject} columns={2} />
                <ConfirmationSection
                    title="Driver Entry"
                    icon={UserRound}
                    tone="financial"
                    aside={
                        <ConfirmationBadge
                            tone={entryType === 'recovery' ? 'danger' : 'info'}
                        >
                            {meta.label}
                        </ConfirmationBadge>
                    }
                >
                    <ConfirmationInfoGrid
                        columns={2}
                        items={[
                            {
                                label: 'Driver',
                                value:
                                    optionName(
                                        drivers,
                                        values.driver_party_id,
                                    ) ?? '—',
                            },
                            {
                                label: 'Entry Date',
                                value: formatDisplayDate(values.entry_date),
                            },
                            {
                                label: 'Amount',
                                value: (
                                    <FinancialValue
                                        value={fromPaise(amountPaise)}
                                        role={
                                            entryType === 'recovery'
                                                ? 'deduction'
                                                : entryType === 'advance'
                                                  ? 'payment'
                                                  : 'neutral'
                                        }
                                    />
                                ),
                            },
                            {
                                label: 'Payment Mode',
                                value:
                                    PAYMENT_MODE_LABEL[values.payment_mode] ??
                                    '—',
                            },
                            {
                                label: 'Bank / Cash Account',
                                value:
                                    optionName(
                                        bankCashAccounts,
                                        values.bank_cash_account_id,
                                    ) ?? 'Adjustment / None',
                            },
                            {
                                label: 'Remark',
                                value: values.remark || '—',
                            },
                        ]}
                    />
                </ConfirmationSection>
            </div>
            {projection && balance ? (
                <ConfirmationSection
                    title="Driver Settlement for this Trip"
                    icon={Wallet}
                    tone="financial"
                    aside={
                        balance.planned_advance ? (
                            <ConfirmationBadge tone="warning">
                                Planned Advance{' '}
                                {formatAmount(balance.planned_advance)} — not
                                paid
                            </ConfirmationBadge>
                        ) : null
                    }
                >
                    <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                        <ConfirmationDataTable
                            caption="Driver settlement"
                            testId="ownfleet-driver-settlement-table"
                            rows={projection.rows}
                            rowKey={(row) => row.label}
                            columns={[
                                {
                                    key: 'label',
                                    header: 'Item',
                                    render: (row) => (
                                        <span className="font-medium">
                                            {row.label}
                                        </span>
                                    ),
                                },
                                {
                                    key: 'current',
                                    header: 'Current',
                                    align: 'right',
                                    render: (row) => formatAmount(row.current),
                                },
                                {
                                    key: 'change',
                                    header: 'This Entry',
                                    align: 'right',
                                    render: (row) =>
                                        row.change === 0 ? (
                                            '—'
                                        ) : (
                                            <FinancialValue
                                                value={row.change}
                                                role="signed"
                                                format="signedAmount"
                                            />
                                        ),
                                },
                                {
                                    key: 'after',
                                    header: 'After',
                                    align: 'right',
                                    render: (row) => (
                                        <FinancialValue
                                            value={row.after}
                                            role={row.role}
                                        />
                                    ),
                                },
                            ]}
                        />
                        <ConfirmationSummaryCards
                            testId="ownfleet-driver-final-position"
                            items={[finalPosition(projection.netAfter)]}
                        />
                    </div>
                </ConfirmationSection>
            ) : null}
        </ConfirmationDialog>
    );
}

/* ------------------------------------------------------------------ */
/* Credit vendor payment                                               */
/* ------------------------------------------------------------------ */

export type VendorPayables = {
    unpaid_expenses: Array<{
        id: string;
        trip_number: string | null;
        vendor_party_id: string;
        category_name: string | null;
        /** YYYY-MM-DD */
        expense_date: string;
        remaining_amount: string | null;
    }>;
    vendor_balances: Array<{
        vendor_party_id: string;
        vendor_name: string;
        billed: string | null;
        paid: string | null;
        balance_due: string | null;
    }>;
};

/** Pay a credit vendor / fuel pump balance with before and after balance due (Rules §49). Mounted only while open. */
export function OwnFleetVendorPaymentDialog({
    form,
    payables,
    bankCashAccounts,
    onSuccess,
    onClose,
}: {
    form: HTMLFormElement;
    payables: VendorPayables;
    bankCashAccounts: Option[];
    onSuccess: () => void;
    onClose: () => void;
}) {
    const [values] = useState(() => formValues(form));
    const { processing, errors, submit } = useConfirmationVisit();
    const failures = errorMessages(errors);
    const vendor = payables.vendor_balances.find(
        (row) => row.vendor_party_id === values.vendor_party_id,
    );
    const unpaid = payables.unpaid_expenses.filter(
        (row) => row.vendor_party_id === values.vendor_party_id,
    );
    const paymentPaise = toPaise(values.amount);
    const duePaise = toPaise(vendor?.balance_due);
    const dueAfterPaise = duePaise - paymentPaise;

    return (
        <ConfirmationDialog
            open
            onOpenChange={closeHandler(onClose)}
            tone="payment"
            size="large"
            title="Pay Vendor Balance?"
            description="Review the payment against the vendor's credit balance."
            confirmLabel="Pay Vendor"
            processing={processing}
            error={
                failures.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The vendor payment"
                        outcome="recorded"
                        errors={failures}
                    />
                ) : undefined
            }
            onConfirm={() =>
                submit('post', form.getAttribute('action') ?? '', values, {
                    onSuccess: () => {
                        onSuccess();
                        onClose();
                    },
                })
            }
        >
            <div data-testid="ownfleet-vendor-payment-confirmation">
                <ConfirmationSection
                    title="Vendor"
                    icon={Wallet}
                    tone="business"
                >
                    <ConfirmationInfoGrid
                        columns={3}
                        items={[
                            {
                                label: 'Vendor / Fuel Pump',
                                value: vendor?.vendor_name ?? '—',
                            },
                            {
                                label: 'Paid From',
                                value:
                                    optionName(
                                        bankCashAccounts,
                                        values.bank_cash_account_id,
                                    ) ?? '—',
                            },
                            {
                                label: 'Unpaid Credit Expenses',
                                value: String(unpaid.length),
                            },
                        ]}
                    />
                </ConfirmationSection>
            </div>
            <ConfirmationSummaryCards
                testId="ownfleet-vendor-payment-summary"
                items={[
                    {
                        label: 'Total Billed',
                        value: vendor?.billed ?? null,
                    },
                    {
                        label: 'Balance Due',
                        value: fromPaise(duePaise),
                        role: 'outstanding',
                    },
                    {
                        label: 'This Payment',
                        value: fromPaise(paymentPaise),
                        role: 'payment',
                    },
                    {
                        label: 'Balance Due After',
                        value: fromPaise(Math.max(dueAfterPaise, 0)),
                        role: dueAfterPaise > 0 ? 'outstanding' : 'neutral',
                    },
                ]}
            />
            {unpaid.length > 0 ? (
                <ConfirmationDataTable
                    caption="Unpaid credit expenses"
                    testId="ownfleet-vendor-unpaid-expenses"
                    rows={unpaid}
                    rowKey={(row) => row.id}
                    pageSize={4}
                    columns={[
                        {
                            key: 'trip',
                            header: 'Trip / Bilty',
                            render: (row) => row.trip_number ?? '—',
                        },
                        {
                            key: 'category',
                            header: 'Category',
                            render: (row) => row.category_name ?? '—',
                        },
                        {
                            key: 'date',
                            header: 'Expense Date',
                            render: (row) =>
                                formatDisplayDate(row.expense_date),
                        },
                        {
                            key: 'remaining',
                            header: 'Remaining',
                            align: 'right',
                            render: (row) => (
                                <FinancialValue
                                    value={row.remaining_amount}
                                    role="outstanding"
                                />
                            ),
                        },
                    ]}
                />
            ) : null}
            {dueAfterPaise < 0 ? (
                <ConfirmationNotice
                    tone="warning"
                    title="Payment exceeds the balance due"
                    items={[
                        `This payment is ${formatAmount(fromPaise(-dueAfterPaise))} more than the vendor's balance due.`,
                    ]}
                />
            ) : null}
        </ConfirmationDialog>
    );
}
