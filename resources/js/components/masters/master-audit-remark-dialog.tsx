import type { ReactNode } from 'react';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationNotice,
    ConfirmationSection,
    type ConfirmationInfoItem,
} from '@/components/form-confirmation/confirmation-layout';

export type AuditRemarkRecord = {
    /** Record noun used in the error summary, e.g. "The document". */
    subject?: string;
    /** Identification shown at the top of the review (name, number, type, dates). */
    details: ConfirmationInfoItem[];
};

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description: string;
    /** Delete (default), Cancel or Status change; sets colour, icon and default label (Rules §49). */
    tone?: 'delete' | 'cancel' | 'status';
    record?: AuditRemarkRecord;
    /** What happens when the action is confirmed. Delete defaults to the soft-delete consequences. */
    consequences?: string[];
    /** Operation-specific review: amounts, affected relationships or a status change. */
    children?: ReactNode;
    /** Defaults to the tone's label (Confirm Delete / Confirm Cancellation / Confirm Status Change). */
    confirmLabel?: string;
    remarkLabel?: string;
    processing?: boolean;
    /** Server error for the remark field. */
    errorMessage?: string | null;
    /** Server errors not tied to the remark; the dialog stays open showing them. */
    errors?: string[];
    onConfirm: (remark: string) => void;
};

const TONE_OUTCOME: Record<NonNullable<Props['tone']>, string> = {
    delete: 'deleted',
    cancel: 'cancelled',
    status: 'updated',
};

const SOFT_DELETE_CONSEQUENCES = [
    'This is a soft delete: the record leaves active lists and selectors.',
    'Existing transactions, history and the audit trail keep their reference.',
];

/**
 * Remark-confirmed delete / cancel / status change for a single record (Rules §49): record
 * identification, consequences and a mandatory audit remark in the shared confirmation shell.
 */
export function MasterAuditRemarkDialog({
    open,
    onOpenChange,
    title,
    description,
    tone = 'delete',
    record,
    consequences,
    children,
    confirmLabel,
    remarkLabel = 'Audit remark',
    processing = false,
    errorMessage,
    errors = [],
    onConfirm,
}: Props) {
    const resolvedConsequences =
        consequences ?? (tone === 'delete' ? SOFT_DELETE_CONSEQUENCES : []);

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone={tone}
            size="medium"
            title={title}
            description={description}
            confirmLabel={confirmLabel}
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject={record?.subject ?? 'The record'}
                        errors={errors}
                        outcome={TONE_OUTCOME[tone]}
                        hint={null}
                    />
                ) : undefined
            }
            reason={{ label: remarkLabel, error: errorMessage }}
            onConfirm={(remark) => onConfirm(remark ?? '')}
        >
            {record && record.details.length > 0 ? (
                <ConfirmationSection title="Record" tone="destructive">
                    <ConfirmationInfoGrid items={record.details} columns={3} />
                </ConfirmationSection>
            ) : null}
            {children}
            {resolvedConsequences.length > 0 ? (
                <ConfirmationNotice
                    tone={tone === 'status' ? 'warning' : 'danger'}
                    title="What happens next"
                    items={resolvedConsequences}
                    testId="confirmation-consequences"
                />
            ) : null}
        </ConfirmationDialog>
    );
}
