import { Landmark } from 'lucide-react';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationNotice,
    ConfirmationSection,
    ConfirmationStatusChange,
} from '@/components/form-confirmation/confirmation-layout';
import {
    errorMessages,
    useConfirmationVisit,
} from '@/components/form-confirmation/use-confirmation-visit';

export type BillingProfileLifecycleTarget = {
    mode: 'deactivate' | 'reactivate';
    url: string;
    profile: {
        legal_name: string;
        gstin: string | null;
        pan: string | null;
        city: string;
        state_name: string;
        bank_name: string | null;
    };
};

const CONSEQUENCES: Record<BillingProfileLifecycleTarget['mode'], string[]> = {
    deactivate: [
        'The profile can no longer be selected when approving subscription invoices.',
        'Invoices already approved under this profile keep their supplier snapshot unchanged.',
    ],
    reactivate: [
        'The profile becomes selectable again when approving subscription invoices.',
    ],
};

/** Billing Profile deactivation / reactivation with a mandatory audit remark (Rules §49). */
export function BillingProfileLifecycleDialog({
    target,
    onClose,
}: {
    target: BillingProfileLifecycleTarget | null;
    onClose: () => void;
}) {
    const visit = useConfirmationVisit();
    const deactivating = target?.mode === 'deactivate';
    const active = <ConfirmationBadge tone="success">Active</ConfirmationBadge>;
    const inactive = (
        <ConfirmationBadge tone="danger">Inactive</ConfirmationBadge>
    );

    return (
        <ConfirmationDialog
            open={target !== null}
            onOpenChange={(open) => {
                if (!open) {
                    visit.clearErrors();
                    onClose();
                }
            }}
            tone={deactivating ? 'cancel' : 'status'}
            size="medium"
            title={
                deactivating
                    ? 'Deactivate Billing Profile'
                    : 'Reactivate Billing Profile'
            }
            description={target?.profile.legal_name}
            confirmLabel={
                deactivating ? 'Confirm Deactivation' : 'Confirm Reactivation'
            }
            processing={visit.processing}
            error={
                errorMessages(visit.errors, ['remark']).length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The Billing Profile"
                        errors={errorMessages(visit.errors, ['remark'])}
                        outcome={deactivating ? 'deactivated' : 'reactivated'}
                        hint={null}
                    />
                ) : undefined
            }
            reason={{
                label: 'Audit Remark',
                placeholder: 'Reason for the status change',
                error: visit.errors.remark,
            }}
            onConfirm={(remark) => {
                if (target) {
                    visit.submit(
                        'post',
                        target.url,
                        { remark: remark ?? '' },
                        { onSuccess: onClose },
                    );
                }
            }}
        >
            {target ? (
                <>
                    <ConfirmationSection
                        title="Billing Profile"
                        icon={Landmark}
                        tone="business"
                    >
                        <ConfirmationInfoGrid
                            columns={3}
                            items={[
                                {
                                    label: 'Legal Name',
                                    value: target.profile.legal_name,
                                    span: 'full',
                                },
                                {
                                    label: 'GSTIN',
                                    value:
                                        target.profile.gstin || 'Unregistered',
                                },
                                {
                                    label: 'PAN',
                                    value: target.profile.pan || '—',
                                },
                                {
                                    label: 'City / State',
                                    value: `${target.profile.city}, ${target.profile.state_name}`,
                                },
                                {
                                    label: 'Bank',
                                    value: target.profile.bank_name,
                                },
                            ]}
                        />
                    </ConfirmationSection>
                    <ConfirmationStatusChange
                        current={deactivating ? active : inactive}
                        next={deactivating ? inactive : active}
                    />
                    <ConfirmationNotice
                        tone={deactivating ? 'danger' : 'info'}
                        title="What happens next"
                        items={CONSEQUENCES[target.mode]}
                        testId="confirmation-consequences"
                    />
                </>
            ) : null}
        </ConfirmationDialog>
    );
}
