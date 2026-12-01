import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import { ConfirmationSummaryCards } from '@/components/form-confirmation/confirmation-financials';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationNotice,
} from '@/components/form-confirmation/confirmation-layout';
import { formatDisplayDate } from '@/lib/dates';

export type DriverAdvanceEntryType = 'advance' | 'settlement' | 'recovery';

export type DriverAdvanceReview = {
    driverName: string;
    entryType: DriverAdvanceEntryType;
    amount: string;
    accountName: string | null;
    entryDate: string;
    currentNetBalance: string | null;
};

const ENTRY_TYPE: Record<
    DriverAdvanceEntryType,
    { label: string; outcome: string }
> = {
    advance: {
        label: 'Advance',
        outcome: 'Records money paid to the driver from the selected account.',
    },
    settlement: {
        label: 'Settlement',
        outcome:
            "Reduces the driver's outstanding advance as an adjustment entry.",
    },
    recovery: {
        label: 'Recovery',
        outcome:
            'Records money received back from the driver into the selected account.',
    },
};

/** Driver advance, settlement or recovery entry (Rules §49 payment: driver, mode, account, amount). */
export function DriverAdvanceConfirmationDialog({
    open,
    onOpenChange,
    review,
    processing,
    errors,
    onConfirm,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    review: DriverAdvanceReview;
    processing: boolean;
    errors: string[];
    onConfirm: () => void;
}) {
    const entry = ENTRY_TYPE[review.entryType];

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone="payment"
            size="compact"
            title={`Confirm Driver ${entry.label}`}
            description={`${review.driverName} · ${formatDisplayDate(review.entryDate)}`}
            confirmLabel={`Record ${entry.label}`}
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject={`The driver ${entry.label.toLowerCase()}`}
                        outcome="recorded"
                        errors={errors}
                        hint={null}
                    />
                ) : undefined
            }
            onConfirm={onConfirm}
        >
            <ConfirmationInfoGrid
                items={[
                    { label: 'Driver', value: review.driverName, span: 'full' },
                    {
                        label: 'Entry Type',
                        value: (
                            <ConfirmationBadge tone="info">
                                {entry.label}
                            </ConfirmationBadge>
                        ),
                    },
                    {
                        label: 'Bank / Cash',
                        value: review.accountName ?? 'Adjustment / None',
                    },
                ]}
            />
            <ConfirmationSummaryCards
                testId="driver-advance-review-amounts"
                items={[
                    {
                        label: `${entry.label} Amount`,
                        value: review.amount,
                        role: 'payment',
                    },
                    {
                        label: 'Current Net Balance',
                        value: review.currentNetBalance ?? '0',
                        role: 'outstanding',
                    },
                ]}
            />
            <ConfirmationNotice tone="info" items={[entry.outcome]} />
        </ConfirmationDialog>
    );
}
