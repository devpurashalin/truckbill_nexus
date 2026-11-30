import { ShieldCheck, UserRound } from 'lucide-react';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import type { ConfirmationTone } from '@/components/form-confirmation/confirmation-theme';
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

export type OwnerMembershipAction =
    | { kind: 'assignBranch'; url: string; branch: string }
    | {
          kind: 'assignRole';
          url: string;
          branch: string;
          role: string;
          roleId: string;
      }
    | { kind: 'revokeRole'; url: string; branch: string; role: string }
    | {
          kind: 'deactivate';
          url: string;
          branches: string[];
          roles: string[];
      };

type ActionCopy = {
    tone: ConfirmationTone;
    title: string;
    confirmLabel: string;
    outcome: string;
    noticeTone: 'info' | 'danger';
    consequences: string[];
};

function actionCopy(action: OwnerMembershipAction): ActionCopy {
    switch (action.kind) {
        case 'assignBranch':
            return {
                tone: 'status',
                title: 'Assign Branch Access',
                confirmLabel: 'Confirm Assignment',
                outcome: 'assigned',
                noticeTone: 'info',
                consequences: [
                    `The user can enter ${action.branch}.`,
                    'Permissions inside the branch come from roles assigned separately.',
                ],
            };
        case 'assignRole':
            return {
                tone: 'status',
                title: 'Assign Branch Role',
                confirmLabel: 'Confirm Assignment',
                outcome: 'assigned',
                noticeTone: 'info',
                consequences: [
                    `The user is granted the permissions of ${action.role} in ${action.branch}.`,
                    'Owner Panel access is never granted by branch roles.',
                ],
            };
        case 'revokeRole':
            return {
                tone: 'cancel',
                title: 'Revoke Branch Role',
                confirmLabel: 'Confirm Revocation',
                outcome: 'revoked',
                noticeTone: 'danger',
                consequences: [
                    `The user loses the permissions granted by ${action.role} in ${action.branch}.`,
                    'Branch access and other roles stay unchanged.',
                ],
            };
        case 'deactivate':
            return {
                tone: 'cancel',
                title: 'Deactivate Membership',
                confirmLabel: 'Confirm Deactivation',
                outcome: 'deactivated',
                noticeTone: 'danger',
                consequences: [
                    'The membership and every active branch assignment are deactivated.',
                    "The user can no longer enter this company's branches, so their branch roles stop granting access.",
                    'Records and audit history are kept.',
                ],
            };
    }
}

function actionDetails(action: OwnerMembershipAction): ConfirmationInfoItem[] {
    switch (action.kind) {
        case 'assignBranch':
            return [{ label: 'Branch', value: action.branch }];
        case 'assignRole':
        case 'revokeRole':
            return [
                { label: 'Branch', value: action.branch },
                { label: 'Role', value: action.role },
            ];
        case 'deactivate':
            return [
                {
                    label: 'Branch Access Removed',
                    value: action.branches.join(', ') || 'None',
                    span: 'full',
                },
                {
                    label: 'Roles No Longer Effective',
                    value: action.roles.join(', ') || 'None',
                    span: 'full',
                },
            ];
    }
}

/** Owner Panel membership access changes (branch access, roles, deactivation) with a mandatory remark. */
export function OwnerMembershipConfirmationDialog({
    action,
    user,
    onClose,
}: {
    action: OwnerMembershipAction | null;
    user: ConfirmationInfoItem[];
    onClose: () => void;
}) {
    const visit = useConfirmationVisit();

    if (action === null) {
        return null;
    }

    const copy = actionCopy(action);
    const otherErrors = errorMessages(visit.errors, ['remark']);

    return (
        <ConfirmationDialog
            open
            onOpenChange={(open) => {
                if (!open) {
                    visit.clearErrors();
                    onClose();
                }
            }}
            tone={copy.tone}
            size="medium"
            title={copy.title}
            confirmLabel={copy.confirmLabel}
            processing={visit.processing}
            error={
                otherErrors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The change"
                        errors={otherErrors}
                        outcome={copy.outcome}
                        hint={null}
                    />
                ) : undefined
            }
            reason={{
                label: 'Remark',
                placeholder: 'Reason for this access change',
                error: visit.errors.remark,
            }}
            onConfirm={(remark) =>
                visit.submit(
                    'post',
                    action.url,
                    {
                        remark: remark ?? '',
                        ...(action.kind === 'assignRole'
                            ? { role_id: action.roleId }
                            : {}),
                    },
                    { onSuccess: onClose },
                )
            }
        >
            <ConfirmationSection title="User" icon={UserRound} tone="business">
                <ConfirmationInfoGrid columns={3} items={user} />
            </ConfirmationSection>
            <ConfirmationSection
                title="Access change"
                icon={ShieldCheck}
                tone={copy.tone === 'cancel' ? 'warning' : 'neutral'}
            >
                <ConfirmationInfoGrid
                    columns={2}
                    items={actionDetails(action)}
                />
                {action.kind === 'deactivate' ? (
                    <ConfirmationStatusChange
                        current={
                            <ConfirmationBadge tone="success">
                                Active
                            </ConfirmationBadge>
                        }
                        next={
                            <ConfirmationBadge tone="danger">
                                Deactivated
                            </ConfirmationBadge>
                        }
                    />
                ) : null}
            </ConfirmationSection>
            <ConfirmationNotice
                tone={copy.noticeTone}
                title="What happens next"
                items={copy.consequences}
                testId="confirmation-consequences"
            />
        </ConfirmationDialog>
    );
}
