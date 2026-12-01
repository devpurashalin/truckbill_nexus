import { CircleDot } from 'lucide-react';
import { ChangeComparisonTable } from '@/components/form-confirmation/change-comparison-table';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationEditRemark,
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationSection,
} from '@/components/form-confirmation/confirmation-layout';
import type { ChangeReview } from '@/components/form-confirmation/types';
import type { TyreAxleDraft } from '@/components/masters/tyre-layout-form-fields';
import { derivePreviewPositions } from '@/components/masters/tyre-layout-preview';

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    name: string;
    axles: TyreAxleDraft[];
    spareTyreCount: number;
    /** Edit mode: changed fields and the mandatory audit remark. */
    edit?: { changes: ChangeReview[]; remark: string };
    processing: boolean;
    errors: string[];
    onConfirm: () => void;
};

export function tyreAxlesSummary(axles: TyreAxleDraft[]): string {
    if (axles.length === 0) {
        return 'No axles';
    }

    return [...axles]
        .sort((a, b) => a.sequence - b.sequence)
        .map(
            (axle) =>
                `Axle ${axle.sequence}: ${axle.configuration === 'dual' ? 'Dual' : 'Single'}`,
        )
        .join(', ');
}

/** Tyre layout create (compact) and edit (changed fields + remark) confirmation (Rules §49). */
export function TyreLayoutConfirmationDialog({
    open,
    onOpenChange,
    name,
    axles,
    spareTyreCount,
    edit,
    processing,
    errors,
    onConfirm,
}: Props) {
    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone={edit ? 'update' : 'create'}
            size={edit ? 'medium' : 'compact'}
            title={edit ? 'Confirm Tyre Layout Update' : 'Confirm Tyre Layout'}
            description={
                edit
                    ? 'Review the changed fields before updating this tyre layout.'
                    : 'Create this tyre layout and select it on the form.'
            }
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The tyre layout"
                        errors={errors}
                    />
                ) : undefined
            }
            onConfirm={onConfirm}
        >
            <ConfirmationSection
                title="Tyre Layout"
                icon={CircleDot}
                tone="business"
            >
                <ConfirmationInfoGrid
                    columns={3}
                    items={[
                        { label: 'Layout Name', value: name, span: 'full' },
                        { label: 'Axles', value: String(axles.length) },
                        {
                            label: 'Road Tyres',
                            value: String(derivePreviewPositions(axles).length),
                        },
                        { label: 'Spare Tyres', value: String(spareTyreCount) },
                        ...(edit
                            ? []
                            : [
                                  {
                                      label: 'Configuration',
                                      value: tyreAxlesSummary(axles),
                                      span: 'full' as const,
                                  },
                              ]),
                    ]}
                />
            </ConfirmationSection>
            {edit ? (
                <>
                    <ChangeComparisonTable changes={edit.changes} />
                    <ConfirmationEditRemark remark={edit.remark} />
                </>
            ) : null}
        </ConfirmationDialog>
    );
}
