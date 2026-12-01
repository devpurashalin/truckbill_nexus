import { UserRound } from 'lucide-react';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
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
import { MasterAuditRemarkDialog } from '@/components/masters/master-audit-remark-dialog';

const CLOSED_STATUSES = ['lost', 'disqualified'];

export function leadStatusLabel(status: string): string {
    return status
        .split('_')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');
}

function LeadSection({ lead }: { lead: ConfirmationInfoItem[] }) {
    return (
        <ConfirmationSection title="Lead" icon={UserRound} tone="business">
            <ConfirmationInfoGrid columns={3} items={lead} />
        </ConfirmationSection>
    );
}

type DialogBaseProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    url: string;
    lead: ConfirmationInfoItem[];
};

function useLeadVisit(onOpenChange: (open: boolean) => void) {
    const visit = useConfirmationVisit();

    return {
        visit,
        handleOpenChange: (next: boolean) => {
            visit.clearErrors();
            onOpenChange(next);
        },
        close: () => onOpenChange(false),
    };
}

/** Internal note entry on a CRM lead; the note is the dialog's mandatory text. */
export function LeadNoteDialog({
    open,
    onOpenChange,
    url,
    lead,
}: DialogBaseProps) {
    const { visit, handleOpenChange, close } = useLeadVisit(onOpenChange);
    const otherErrors = errorMessages(visit.errors, ['body']);

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={handleOpenChange}
            tone="create"
            size="compact"
            title="Add Lead Note"
            description="Notes appear in the lead's activity timeline."
            confirmLabel="Confirm & Add Note"
            dismissLabel="Cancel"
            processing={visit.processing}
            error={
                otherErrors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The note"
                        errors={otherErrors}
                        hint={null}
                    />
                ) : undefined
            }
            reason={{
                label: 'Note',
                placeholder: 'What did you learn or agree with the prospect?',
                error: visit.errors.body,
            }}
            onConfirm={(body) =>
                visit.submit(
                    'post',
                    url,
                    { body: body ?? '' },
                    { onSuccess: close },
                )
            }
        >
            <LeadSection lead={lead} />
        </ConfirmationDialog>
    );
}

/** CRM lead status change; Lost / Disqualified close the lead and need a remark. */
export function LeadStatusDialog({
    open,
    onOpenChange,
    url,
    lead,
    currentStatus,
    nextStatus,
    remark,
    onChanged,
}: DialogBaseProps & {
    currentStatus: string;
    nextStatus: string;
    remark: string;
    onChanged: () => void;
}) {
    const { visit, handleOpenChange, close } = useLeadVisit(onOpenChange);
    const closing = CLOSED_STATUSES.includes(nextStatus);
    const errors = errorMessages(visit.errors);

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={handleOpenChange}
            tone={closing ? 'cancel' : 'status'}
            size="compact"
            title="Change Lead Status"
            confirmLabel="Confirm Status Change"
            processing={visit.processing}
            confirmDisabled={closing && remark.trim() === ''}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The status"
                        errors={errors}
                        outcome="changed"
                    />
                ) : undefined
            }
            onConfirm={() =>
                visit.submit(
                    'post',
                    url,
                    { status: nextStatus, remark },
                    {
                        onSuccess: () => {
                            close();
                            onChanged();
                        },
                    },
                )
            }
        >
            <LeadSection lead={lead} />
            <ConfirmationStatusChange
                current={
                    <ConfirmationBadge tone="neutral">
                        {leadStatusLabel(currentStatus)}
                    </ConfirmationBadge>
                }
                next={
                    <ConfirmationBadge tone={closing ? 'danger' : 'info'}>
                        {leadStatusLabel(nextStatus)}
                    </ConfirmationBadge>
                }
            />
            <ConfirmationInfoGrid
                columns={1}
                items={[{ label: 'Remark', value: remark.trim() || '—' }]}
            />
            {closing ? (
                <ConfirmationNotice
                    tone={remark.trim() === '' ? 'danger' : 'warning'}
                    title="What happens next"
                    items={[
                        'The lead leaves the active sales pipeline.',
                        ...(remark.trim() === ''
                            ? [
                                  'A remark is required for this status. Go back and enter one.',
                              ]
                            : []),
                    ]}
                    testId="confirmation-consequences"
                />
            ) : null}
        </ConfirmationDialog>
    );
}

/** Sends or resends the onboarding invitation e-mail of a CRM lead (external, cannot be recalled). */
export function LeadInviteSendDialog({
    open,
    onOpenChange,
    url,
    lead,
    recipient,
    resend,
}: DialogBaseProps & { recipient: string; resend: boolean }) {
    const { visit, handleOpenChange, close } = useLeadVisit(onOpenChange);
    const errors = errorMessages(visit.errors);

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={handleOpenChange}
            tone={resend ? 'update' : 'create'}
            size="compact"
            title={
                resend
                    ? 'Resend Onboarding Invitation'
                    : 'Send Onboarding Invitation'
            }
            description={recipient}
            confirmLabel={resend ? 'Resend Invitation' : 'Send Invitation'}
            processing={visit.processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The invitation"
                        errors={errors}
                        outcome="sent"
                        hint={null}
                    />
                ) : undefined
            }
            onConfirm={() =>
                visit.submit('post', url, {}, { onSuccess: close })
            }
        >
            <LeadSection lead={lead} />
            <ConfirmationNotice
                tone="info"
                title="What happens next"
                items={[
                    `An onboarding e-mail is sent to ${recipient}; a sent e-mail cannot be recalled.`,
                    'The prospect uses the invitation link to set up their TruckBill company.',
                ]}
                testId="confirmation-consequences"
            />
        </ConfirmationDialog>
    );
}

/** Revokes the pending onboarding invitation of a CRM lead. */
export function LeadInviteRevokeDialog({
    open,
    onOpenChange,
    url,
    lead,
    recipient,
}: DialogBaseProps & { recipient: string }) {
    const { visit, handleOpenChange, close } = useLeadVisit(onOpenChange);
    const otherErrors = errorMessages(visit.errors, ['remark']);

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={handleOpenChange}
            tone="cancel"
            size="compact"
            title="Revoke Onboarding Invitation"
            description={recipient}
            confirmLabel="Confirm Revocation"
            processing={visit.processing}
            error={
                otherErrors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The invitation"
                        errors={otherErrors}
                        outcome="revoked"
                        hint={null}
                    />
                ) : undefined
            }
            reason={{
                label: 'Revoke Remark',
                placeholder: 'Reason for revoking this invitation',
                error: visit.errors.remark,
            }}
            onConfirm={(remark) =>
                visit.submit(
                    'post',
                    url,
                    { remark: remark ?? '' },
                    { onSuccess: close },
                )
            }
        >
            <LeadSection lead={lead} />
            <ConfirmationNotice
                tone="danger"
                title="What happens next"
                items={[
                    'The invitation link stops working; the recipient can no longer complete onboarding with it.',
                ]}
                testId="confirmation-consequences"
            />
        </ConfirmationDialog>
    );
}

/** Soft delete of a CRM lead with a mandatory audit remark. */
export function LeadDeleteDialog({
    open,
    onOpenChange,
    url,
    lead,
    contactName,
}: DialogBaseProps & { contactName: string }) {
    const { visit, handleOpenChange, close } = useLeadVisit(onOpenChange);

    return (
        <MasterAuditRemarkDialog
            open={open}
            onOpenChange={handleOpenChange}
            title="Delete Lead"
            description={contactName}
            record={{ subject: 'The lead', details: lead }}
            consequences={[
                'The lead is soft-deleted and leaves the CRM lead list.',
                'Its notes, follow-ups and audit history are kept.',
            ]}
            processing={visit.processing}
            errorMessage={visit.errors.remark}
            errors={errorMessages(visit.errors, ['remark'])}
            onConfirm={(remark) =>
                visit.submit('delete', url, { remark }, { onSuccess: close })
            }
        />
    );
}
