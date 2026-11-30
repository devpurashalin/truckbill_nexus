import { router } from '@inertiajs/react';
import { ReceiptText } from 'lucide-react';
import { useState } from 'react';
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

type Props = {
    title: string;
    identification: ConfirmationInfoItem[];
    vouchers?: VoucherStatusVoucher[];
    currentStatusLabel: string;
    nextStatus: string;
    url: string;
    /** Extra request fields, e.g. the voucher ids of a bulk transition. */
    data?: Record<string, string | string[]>;
    onClose: () => void;
};

function consequences(nextStatus: string, isGroup: boolean): string[] {
    const subject = isGroup ? 'Every voucher listed' : 'The voucher';
    if (nextStatus === 'paid') {
        return [
            `${subject} is marked Paid and posted to accounting.`,
            'Paid vouchers cannot be edited or moved back to an earlier status.',
        ];
    }

    return [
        `${subject} moves to ${voucherStatusLabel(nextStatus)}.`,
        'The amount stays deducted from the Lorry Hire outstanding balance.',
    ];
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
    onClose,
}: Props) {
    const [processing, setProcessing] = useState(false);
    const [errors, setErrors] = useState<string[]>([]);
    const nextLabel = voucherStatusLabel(nextStatus);

    const confirm = () => {
        router.post(
            url,
            { ...data, status: nextStatus },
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
            size={vouchers.length > 0 ? 'large' : 'medium'}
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
