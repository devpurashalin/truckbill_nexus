import { router } from '@inertiajs/react';
import { ReceiptText } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
import { ConfirmationDataTable } from '@/components/form-confirmation/confirmation-data-table';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import { FinancialValue } from '@/components/form-confirmation/confirmation-financials';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationNotice,
    ConfirmationSection,
    ConfirmationStatusChange,
    type ConfirmationInfoItem,
} from '@/components/form-confirmation/confirmation-layout';
import {
    SearchableCombobox,
    type ComboboxOption,
} from '@/components/searchable-combobox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export type VoucherStatusVoucher = {
    id: string;
    voucherNumber: string;
    hireNumber: string | null;
    biltyNumber: string | null;
    amount: string | null;
    statusLabel: string;
};

const VOUCHER_STATUS_LABEL: Record<string, string> = {
    pending: 'Pending',
    in_progress: 'In Progress',
    paid: 'Paid',
};

export function voucherStatusLabel(status: string): string {
    return VOUCHER_STATUS_LABEL[status] ?? status;
}

type BankCashOption = { id: string; name: string };

type Props = {
    title: string;
    identification: ConfirmationInfoItem[];
    vouchers?: VoucherStatusVoucher[];
    currentStatusLabel: string;
    nextStatus: string;
    url: string;
    /** Extra request fields, e.g. the voucher ids of a bulk transition. */
    data?: Record<string, string | string[]>;
    paymentMode?: string | null;
    bankCashAccountId?: string | null;
    bankCashAccounts?: BankCashOption[];
    onClose: () => void;
};

function consequences(nextStatus: string, isGroup: boolean): string[] {
    const subject = isGroup ? 'Every voucher listed' : 'The voucher';
    if (nextStatus === 'paid') {
        return [
            `${subject} is marked Paid and posted to accounting when Accounting is enabled.`,
            'Cash/Bank movement is recorded only on this realization step.',
            'Paid vouchers cannot be edited or moved back to an earlier status.',
        ];
    }

    return [
        `${subject} moves to ${voucherStatusLabel(nextStatus)}.`,
        'The amount stays deducted from the Lorry Hire outstanding balance.',
        'Bank or Cash Account remains optional until Mark as Paid.',
    ];
}

function needsSettlementAccount(
    paymentMode: string | null | undefined,
): boolean {
    return paymentMode === 'bank' || paymentMode === 'cash';
}

/** Voucher / Combined Payment status transition (Rules §49). Mounted only while open. */
export function VoucherStatusDialog({
    title,
    identification,
    vouchers = [],
    currentStatusLabel,
    nextStatus,
    url,
    data = {},
    paymentMode = null,
    bankCashAccountId = null,
    bankCashAccounts = [],
    onClose,
}: Props) {
    const [processing, setProcessing] = useState(false);
    const [errors, setErrors] = useState<string[]>([]);
    const [accountId, setAccountId] = useState(bankCashAccountId ?? '');
    const [cashReference, setCashReference] = useState('');
    const nextLabel = voucherStatusLabel(nextStatus);
    const requireAccount =
        nextStatus === 'paid' && needsSettlementAccount(paymentMode);
    const accountOptions = useMemo<ComboboxOption[]>(
        () =>
            bankCashAccounts.map((account) => ({
                id: account.id,
                label: account.name,
            })),
        [bankCashAccounts],
    );
    const accountLabel =
        paymentMode === 'cash' ? 'Cash Account' : 'Bank Account';

    const confirm = () => {
        if (requireAccount && accountId.trim() === '') {
            setErrors([`Select the ${accountLabel} used for this payment.`]);
            return;
        }

        router.post(
            url,
            {
                ...data,
                status: nextStatus,
                ...(requireAccount
                    ? {
                          bank_cash_account_id: accountId,
                          cash_reference: cashReference.trim() || undefined,
                      }
                    : {}),
            },
            {
                preserveScroll: true,
                onStart: () => {
                    setProcessing(true);
                    setErrors([]);
                },
                onSuccess: onClose,
                onError: (visitErrors) =>
                    setErrors([...new Set(Object.values(visitErrors))]),
                onFinish: () => setProcessing(false),
            },
        );
    };

    return (
        <ConfirmationDialog
            open
            onOpenChange={(open) => {
                if (!open) {
                    onClose();
                }
            }}
            tone="status"
            size={vouchers.length > 0 || requireAccount ? 'large' : 'medium'}
            title={title}
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The status"
                        errors={errors}
                    />
                ) : undefined
            }
            onConfirm={confirm}
        >
            <ConfirmationSection
                title="Payment"
                icon={ReceiptText}
                tone="financial"
            >
                <ConfirmationInfoGrid columns={3} items={identification} />
            </ConfirmationSection>
            <ConfirmationStatusChange
                current={
                    <ConfirmationBadge tone="neutral">
                        {currentStatusLabel}
                    </ConfirmationBadge>
                }
                next={
                    <ConfirmationBadge
                        tone={nextStatus === 'paid' ? 'success' : 'info'}
                    >
                        {nextLabel}
                    </ConfirmationBadge>
                }
            />
            {requireAccount ? (
                <ConfirmationSection
                    title="Payment Realization"
                    icon={ReceiptText}
                    tone="financial"
                >
                    <div className="grid gap-3 sm:grid-cols-2">
                        <SearchableCombobox
                            id="voucher_status_bank_cash_account_id"
                            name="bank_cash_account_id"
                            label={accountLabel}
                            required
                            options={accountOptions}
                            value={accountId}
                            onValueChange={(id) => setAccountId(id)}
                            placeholder={`Select ${accountLabel.toLowerCase()}…`}
                            emptyMessage="No accounts in this branch."
                        />
                        <div className="space-y-1">
                            <Label htmlFor="voucher_status_cash_reference">
                                Transaction Reference
                            </Label>
                            <Input
                                id="voucher_status_cash_reference"
                                value={cashReference}
                                onChange={(event) =>
                                    setCashReference(event.target.value)
                                }
                                placeholder="Optional UTR / slip no."
                            />
                        </div>
                    </div>
                </ConfirmationSection>
            ) : null}
            {vouchers.length > 0 ? (
                <ConfirmationDataTable
                    caption="Vouchers moving together"
                    testId="voucher-status-vouchers"
                    rows={vouchers}
                    rowKey={(row) => row.id}
                    pageSize={6}
                    columns={[
                        {
                            key: 'voucher',
                            header: 'Voucher No.',
                            render: (row) => (
                                <span className="font-medium">
                                    {row.voucherNumber}
                                </span>
                            ),
                        },
                        {
                            key: 'bilty',
                            header: 'Bilty No.',
                            render: (row) => row.biltyNumber ?? '—',
                        },
                        {
                            key: 'hire',
                            header: 'Lorry Hire No.',
                            render: (row) => row.hireNumber ?? '—',
                        },
                        {
                            key: 'status',
                            header: 'Status',
                            render: (row) => row.statusLabel,
                        },
                        {
                            key: 'amount',
                            header: 'Amount',
                            align: 'right',
                            render: (row) => (
                                <FinancialValue
                                    value={row.amount}
                                    role="payment"
                                />
                            ),
                        },
                    ]}
                />
            ) : null}
            <ConfirmationNotice
                tone={nextStatus === 'paid' ? 'warning' : 'info'}
                title="What happens next"
                testId="voucher-status-consequences"
                items={consequences(nextStatus, vouchers.length > 0)}
            />
        </ConfirmationDialog>
    );
}
