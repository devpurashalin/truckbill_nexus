import { Building2 } from 'lucide-react';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationSection,
} from '@/components/form-confirmation/confirmation-layout';

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    companyName: string;
    branchName: string;
    branchLocation?: string | null;
    processing?: boolean;
    /** Server errors from the entry request; the dialog stays open showing them. */
    errors?: string[];
    onConfirm: () => void;
    onCancel: () => void;
};

/** Compact branch workspace entry confirmation (Rules §42 / §49). */
export function BranchEntryConfirmationDialog({
    open,
    onOpenChange,
    companyName,
    branchName,
    branchLocation,
    processing,
    errors = [],
    onConfirm,
    onCancel,
}: Props) {
    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone="status"
            size="compact"
            title="Enter this branch?"
            description="Operational screens will work in this branch until you leave it."
            confirmLabel="Enter Branch"
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The branch"
                        errors={errors}
                        outcome="entered"
                        hint={null}
                    />
                ) : undefined
            }
            onConfirm={onConfirm}
            onDismiss={onCancel}
        >
            <ConfirmationSection
                title="Branch workspace"
                icon={Building2}
                tone="business"
            >
                <ConfirmationInfoGrid
                    columns={2}
                    items={[
                        { label: 'Company', value: companyName },
                        { label: 'Branch', value: branchName },
                        {
                            label: 'Location',
                            value: branchLocation || null,
                            span: 'full',
                        },
                    ]}
                />
            </ConfirmationSection>
        </ConfirmationDialog>
    );
}
