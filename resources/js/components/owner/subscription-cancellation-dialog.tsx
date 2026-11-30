import { CalendarClock } from 'lucide-react';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationNotice,
    ConfirmationSection,
    ConfirmationStatusChange,
} from '@/components/form-confirmation/confirmation-layout';
import { FinancialValue } from '@/components/form-confirmation/confirmation-financials';
import {
    errorMessages,
    useConfirmationVisit,
} from '@/components/form-confirmation/use-confirmation-visit';
import { formatDisplayDate } from '@/lib/dates';

export type SubscriptionCancellationTarget = {
    mode: 'schedule' | 'withdraw';
    url: string;
    subscriptionId: string;
    companyName: string;
    tenure: string | null;
    modules: string[];
    discountedAnnualTotal: string | null;
    effectiveOn: string | null;
};

function humanize(value: string): string {
    const words = value.replaceAll('_', ' ').trim();

    return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Owner Panel subscription cancellation schedule / withdrawal with a mandatory remark. */
export function SubscriptionCancellationDialog({
    target,
    onClose,
}: {
    target: SubscriptionCancellationTarget | null;
    onClose: () => void;
}) {
    const visit = useConfirmationVisit();

    if (target === null) {
        return null;
    }

    const scheduling = target.mode === 'schedule';
    const effectiveOn = formatDisplayDate(target.effectiveOn);
    const otherErrors = errorMessages(visit.errors, ['remark']);
    const renewing = (
        <ConfirmationBadge tone="success">Renewing</ConfirmationBadge>
    );
    const ending = (
        <ConfirmationBadge tone="danger">
            Cancellation Scheduled
        </ConfirmationBadge>
    );

    return (
        <ConfirmationDialog
            open
            onOpenChange={(open) => {
                if (!open) {
                    visit.clearErrors();
                    onClose();
                }
            }}
            tone={scheduling ? 'cancel' : 'status'}
            size="medium"
            title={
                scheduling
                    ? 'Schedule Subscription Cancellation'
                    : 'Withdraw Subscription Cancellation'
            }
            description={target.companyName}
            confirmLabel={
                scheduling ? 'Confirm Cancellation' : 'Confirm Withdrawal'
            }
            processing={visit.processing}
            error={
                otherErrors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The cancellation"
                        errors={otherErrors}
                        outcome={scheduling ? 'scheduled' : 'withdrawn'}
                        hint={null}
                    />
                ) : undefined
            }
            reason={{
                label: scheduling ? 'Cancellation Remark' : 'Withdrawal Remark',
                placeholder: scheduling
                    ? 'Why is the subscription being cancelled?'
                    : 'Why is the subscription being kept?',
                error: visit.errors.remark,
            }}
            onConfirm={(remark) =>
                visit.submit(
                    'post',
                    target.url,
                    {
                        subscription_id: target.subscriptionId,
                        remark: remark ?? '',
                    },
                    { onSuccess: onClose },
                )
            }
        >
            <ConfirmationSection
                title="Subscription"
                icon={CalendarClock}
                tone="business"
            >
                <ConfirmationInfoGrid
                    columns={3}
                    items={[
                        {
                            label: 'Tenure',
                            value: target.tenure
                                ? humanize(target.tenure)
                                : '—',
                        },
                        {
                            label: 'Annual Amount',
                            value: (
                                <FinancialValue
                                    value={target.discountedAnnualTotal}
                                    role="total"
                                />
                            ),
                        },
                        { label: 'Common Renewal Date', value: effectiveOn },
                        {
                            label: 'Modules',
                            value:
                                target.modules.map(humanize).join(', ') || '—',
                            span: 'full',
                        },
                    ]}
                />
            </ConfirmationSection>
            <ConfirmationStatusChange
                current={scheduling ? renewing : ending}
                next={scheduling ? ending : renewing}
                effectiveDate={effectiveOn}
            />
            <ConfirmationNotice
                tone={scheduling ? 'danger' : 'info'}
                title="What happens next"
                items={
                    scheduling
                        ? [
                              `The subscription stays active until ${effectiveOn} and does not renew after it.`,
                              'You can withdraw the cancellation before that date.',
                          ]
                        : [
                              `The pending cancellation is removed; the subscription continues to renew on ${effectiveOn}.`,
                          ]
                }
                testId="confirmation-consequences"
            />
        </ConfirmationDialog>
    );
}
