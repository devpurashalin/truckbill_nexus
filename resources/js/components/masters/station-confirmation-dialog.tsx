import { MapPin } from 'lucide-react';
import { ChangeComparisonTable } from '@/components/form-confirmation/change-comparison-table';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationEditRemark,
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationSection,
} from '@/components/form-confirmation/confirmation-layout';
import type { ChangeReview } from '@/components/form-confirmation/types';

export type StationReview = {
    name: string;
    state: string;
    city: string;
    /** `undefined` when the form has no Default Transporter field. */
    defaultTransporter?: string;
    /** `undefined` when the form has no Active toggle. */
    isActive?: boolean;
};

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    station: StationReview;
    /** Edit mode: changed fields and the mandatory audit remark. */
    edit?: { changes: ChangeReview[]; remark: string };
    description: string;
    processing: boolean;
    errors: string[];
    onConfirm: () => void;
};

function StationStatusBadge({ active }: { active: boolean }) {
    return (
        <ConfirmationBadge tone={active ? 'success' : 'neutral'}>
            {active ? 'Active' : 'Inactive'}
        </ConfirmationBadge>
    );
}

/** Station create (compact) and edit (changed fields + remark) confirmation (Rules §49). */
export function StationConfirmationDialog({
    open,
    onOpenChange,
    station,
    edit,
    description,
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
            title={edit ? 'Confirm Station Update' : 'Confirm Station'}
            description={description}
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The station"
                        errors={errors}
                    />
                ) : undefined
            }
            onConfirm={onConfirm}
        >
            <ConfirmationSection
                title="Station"
                icon={MapPin}
                tone="route"
                aside={
                    station.isActive === undefined || edit ? null : (
                        <StationStatusBadge active={station.isActive} />
                    )
                }
            >
                <ConfirmationInfoGrid
                    columns={edit ? 3 : 2}
                    items={[
                        {
                            label: 'Station Name',
                            value: station.name,
                            span: edit ? undefined : 'full',
                        },
                        { label: 'State', value: station.state },
                        { label: 'City', value: station.city },
                        ...(edit
                            ? []
                            : [
                                  {
                                      label: 'Default Transporter',
                                      value: station.defaultTransporter,
                                      span: 'full' as const,
                                  },
                              ]),
                    ]}
                />
            </ConfirmationSection>
            {edit ? (
                <>
                    {edit.changes.length > 0 ? (
                        <ChangeComparisonTable changes={edit.changes} />
                    ) : (
                        <p className="text-sm text-muted-foreground">
                            No field changes detected.
                        </p>
                    )}
                    <ConfirmationEditRemark remark={edit.remark} />
                </>
            ) : null}
        </ConfirmationDialog>
    );
}
