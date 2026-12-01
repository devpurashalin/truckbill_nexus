import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationNotice,
    ConfirmationSection,
    ConfirmationStatusChange,
} from '@/components/form-confirmation/confirmation-layout';
import type { ConfirmationInfoItem } from '@/components/form-confirmation/confirmation-layout';
import {
    errorMessages,
    useConfirmationVisit,
} from '@/components/form-confirmation/use-confirmation-visit';
import { MapPinned } from 'lucide-react';
import { WorkspaceStatusBadge } from '@/components/workspace-status-badge';

export type GeographyStatusTarget = {
    kind: 'State' | 'City';
    name: string;
    isActive: boolean;
    url: string;
    details: ConfirmationInfoItem[];
};

/** Activate or deactivate a geographic master. Historical addresses keep their saved names. */
export function GeographyStatusDialog({
    open,
    onOpenChange,
    target,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    target: GeographyStatusTarget | null;
}) {
    const visit = useConfirmationVisit();
    if (target === null) {
        return null;
    }

    const nextActive = !target.isActive;
    const otherErrors = errorMessages(visit.errors, ['remark']);

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={(next) => {
                visit.clearErrors();
                onOpenChange(next);
            }}
            tone={target.isActive ? 'cancel' : 'status'}
            size="compact"
            title={
                target.isActive
                    ? `Deactivate ${target.kind}`
                    : `Reactivate ${target.kind}`
            }
            description={
                target.isActive
                    ? 'New selections stop offering this record. Saved addresses are unchanged.'
                    : 'The record can be selected again. Saved addresses are unchanged.'
            }
            confirmLabel={
                target.isActive ? 'Confirm Deactivation' : 'Confirm Activation'
            }
            processing={visit.processing}
            error={
                otherErrors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject={`The ${target.kind.toLowerCase()}`}
                        errors={otherErrors}
                        outcome={nextActive ? 'reactivated' : 'deactivated'}
                        hint={null}
                    />
                ) : undefined
            }
            reason={{
                label: 'Status Change Remark',
                placeholder: `Reason for ${target.isActive ? 'deactivating' : 'reactivating'} this ${target.kind.toLowerCase()}`,
                error: visit.errors.remark,
            }}
            onConfirm={(remark) =>
                visit.submit(
                    'post',
                    target.url,
                    { remark: remark ?? '' },
                    { onSuccess: () => onOpenChange(false) },
                )
            }
        >
            <ConfirmationSection
                title={target.kind}
                icon={MapPinned}
                tone="business"
            >
                <ConfirmationInfoGrid columns={2} items={target.details} />
            </ConfirmationSection>
            <ConfirmationStatusChange
                current={
                    <WorkspaceStatusBadge
                        status={target.isActive ? 'active' : 'deactivated'}
                    />
                }
                next={
                    <WorkspaceStatusBadge
                        status={nextActive ? 'active' : 'deactivated'}
                    />
                }
            />
            <ConfirmationNotice
                tone={target.isActive ? 'danger' : 'info'}
                title="What happens next"
                items={[
                    target.isActive
                        ? 'New selections no longer offer this record.'
                        : 'The record can be selected again.',
                    'Historical references remain intact.',
                ]}
                testId="confirmation-consequences"
            />
        </ConfirmationDialog>
    );
}
