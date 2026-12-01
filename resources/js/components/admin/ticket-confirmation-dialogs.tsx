import { LifeBuoy, UserRound } from 'lucide-react';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationNotice,
    ConfirmationSection,
    ConfirmationStatusChange,
} from '@/components/form-confirmation/confirmation-layout';
import { WorkspaceStatusBadge } from '@/components/workspace-status-badge';

const STATUS_LABEL: Record<string, string> = {
    open: 'Open',
    in_progress: 'In progress',
    on_hold: 'On hold',
    resolved: 'Resolved',
    closed: 'Closed',
};

export function ticketStatusLabel(status: string): string {
    return STATUS_LABEL[status] ?? status.replaceAll('_', ' ');
}

export function TicketStatusConfirmationDialog({
    open,
    onOpenChange,
    subject,
    currentStatus,
    nextStatus,
    remark,
    processing,
    errors,
    onConfirm,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    subject: string;
    currentStatus: string;
    nextStatus: string;
    remark: string;
    processing: boolean;
    errors: string[];
    onConfirm: () => void;
}) {
    const closing = nextStatus === 'closed';

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone={closing ? 'cancel' : 'status'}
            size="compact"
            title={closing ? 'Confirm Close Ticket' : 'Confirm Ticket Status'}
            description={subject}
            confirmLabel={closing ? 'Confirm Close' : 'Confirm Status Change'}
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The ticket"
                        errors={errors}
                    />
                ) : undefined
            }
            onConfirm={onConfirm}
        >
            <ConfirmationSection title="Ticket" icon={LifeBuoy} tone="business">
                <ConfirmationInfoGrid
                    columns={1}
                    items={[
                        { label: 'Subject', value: subject },
                        { label: 'Remark', value: remark || '—' },
                    ]}
                />
            </ConfirmationSection>
            <ConfirmationStatusChange
                current={
                    <WorkspaceStatusBadge
                        status={ticketStatusLabel(currentStatus)}
                    />
                }
                next={
                    <WorkspaceStatusBadge
                        status={ticketStatusLabel(nextStatus)}
                    />
                }
            />
            {closing ? (
                <ConfirmationNotice
                    tone="danger"
                    title="What happens next"
                    items={['A closed ticket cannot move to another status.']}
                    testId="confirmation-consequences"
                />
            ) : null}
        </ConfirmationDialog>
    );
}

export function TicketAssignConfirmationDialog({
    open,
    onOpenChange,
    subject,
    assignee,
    remark,
    processing,
    errors,
    onConfirm,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    subject: string;
    assignee: string;
    remark: string;
    processing: boolean;
    errors: string[];
    onConfirm: () => void;
}) {
    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone="status"
            size="compact"
            title="Confirm Ticket Assignment"
            description={subject}
            confirmLabel="Confirm Assignment"
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The ticket"
                        errors={errors}
                    />
                ) : undefined
            }
            onConfirm={onConfirm}
        >
            <ConfirmationSection
                title="Assignment"
                icon={UserRound}
                tone="business"
            >
                <ConfirmationInfoGrid
                    columns={1}
                    items={[
                        { label: 'Assignee', value: assignee || '—' },
                        { label: 'Remark', value: remark || '—' },
                    ]}
                />
            </ConfirmationSection>
            <ConfirmationNotice
                tone="info"
                title="What happens next"
                items={['The ticket is routed to the selected internal user.']}
                testId="confirmation-consequences"
            />
        </ConfirmationDialog>
    );
}
