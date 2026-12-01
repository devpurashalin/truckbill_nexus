import { ShieldCheck } from 'lucide-react';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationEditRemark,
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

function RoleSection({ role }: { role: ConfirmationInfoItem[] }) {
    return (
        <ConfirmationSection title="Role" icon={ShieldCheck} tone="business">
            <ConfirmationInfoGrid columns={3} items={role} />
        </ConfirmationSection>
    );
}

function PermissionList({
    title,
    permissions,
    tone,
    testId,
}: {
    title: string;
    permissions: string[];
    tone: 'granted' | 'revoked';
    testId: string;
}) {
    const granted = tone === 'granted';

    return (
        <div
            className={
                granted
                    ? 'rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3'
                    : 'rounded-md border border-destructive/30 bg-destructive/5 p-3'
            }
            data-testid={testId}
        >
            <p
                className={
                    granted
                        ? 'text-xs font-semibold text-emerald-700 uppercase dark:text-emerald-400'
                        : 'text-xs font-semibold text-destructive uppercase'
                }
            >
                {title} ({permissions.length})
            </p>
            {permissions.length === 0 ? (
                <p className="mt-1 text-sm text-muted-foreground">None</p>
            ) : (
                <ul className="mt-1 max-h-36 space-y-0.5 overflow-y-auto text-sm">
                    {permissions.map((permission) => (
                        <li key={permission}>
                            <span aria-hidden>{granted ? '+ ' : '− '}</span>
                            {permission}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

/** Role permission matrix save: granted and revoked permissions with the edit remark. */
export function RolePermissionSyncDialog({
    open,
    onOpenChange,
    url,
    role,
    permissionIds,
    granted,
    revoked,
    remark,
    onSaved,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    url: string;
    role: ConfirmationInfoItem[];
    permissionIds: string[];
    granted: string[];
    revoked: string[];
    remark: string;
    onSaved: () => void;
}) {
    const visit = useConfirmationVisit();
    const errors = errorMessages(visit.errors);

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={(next) => {
                visit.clearErrors();
                onOpenChange(next);
            }}
            tone="update"
            size="medium"
            title="Confirm Role Permission Update"
            processing={visit.processing}
            confirmDisabled={granted.length + revoked.length === 0}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The permissions"
                        errors={errors}
                    />
                ) : undefined
            }
            onConfirm={() =>
                visit.submit(
                    'put',
                    url,
                    { permission_ids: permissionIds, remark },
                    {
                        onSuccess: () => {
                            onOpenChange(false);
                            onSaved();
                        },
                    },
                )
            }
        >
            <RoleSection role={role} />
            <div className="grid gap-3 sm:grid-cols-2">
                <PermissionList
                    title="Permissions granted"
                    permissions={granted}
                    tone="granted"
                    testId="role-permissions-granted"
                />
                <PermissionList
                    title="Permissions revoked"
                    permissions={revoked}
                    tone="revoked"
                    testId="role-permissions-revoked"
                />
            </div>
            <ConfirmationEditRemark remark={remark} />
            <ConfirmationNotice
                tone={revoked.length > 0 ? 'warning' : 'info'}
                title="What happens next"
                items={[
                    'Changes take effect immediately for every user assigned this role.',
                ]}
                testId="confirmation-consequences"
            />
        </ConfirmationDialog>
    );
}

/** Activates or deactivates a custom role with a mandatory remark. */
export function RoleStatusDialog({
    open,
    onOpenChange,
    url,
    role,
    isActive,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    url: string;
    role: ConfirmationInfoItem[];
    isActive: boolean;
}) {
    const visit = useConfirmationVisit();
    const otherErrors = errorMessages(visit.errors, ['remark']);
    const active = <ConfirmationBadge tone="success">Active</ConfirmationBadge>;
    const deactivated = (
        <ConfirmationBadge tone="danger">Deactivated</ConfirmationBadge>
    );

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={(next) => {
                visit.clearErrors();
                onOpenChange(next);
            }}
            tone={isActive ? 'cancel' : 'status'}
            size="compact"
            title={isActive ? 'Deactivate Role' : 'Activate Role'}
            confirmLabel={
                isActive ? 'Confirm Deactivation' : 'Confirm Activation'
            }
            processing={visit.processing}
            error={
                otherErrors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The role"
                        errors={otherErrors}
                        outcome={isActive ? 'deactivated' : 'activated'}
                        hint={null}
                    />
                ) : undefined
            }
            reason={{
                label: 'Status Change Remark',
                placeholder: 'Reason for activating/deactivating this role',
                error: visit.errors.remark,
            }}
            onConfirm={(remark) =>
                visit.submit(
                    'post',
                    url,
                    { remark: remark ?? '' },
                    { onSuccess: () => onOpenChange(false) },
                )
            }
        >
            <RoleSection role={role} />
            <ConfirmationStatusChange
                current={isActive ? active : deactivated}
                next={isActive ? deactivated : active}
            />
            <ConfirmationNotice
                tone={isActive ? 'danger' : 'info'}
                title="What happens next"
                items={
                    isActive
                        ? [
                              'Users assigned this role stop receiving its permissions immediately.',
                              'The role can no longer be newly assigned until it is activated again.',
                          ]
                        : [
                              'Users assigned this role receive its permissions again.',
                          ]
                }
                testId="confirmation-consequences"
            />
        </ConfirmationDialog>
    );
}

export type RoleCreateReview = {
    domain: 'internal' | 'customer';
    name: string;
    description: string;
};

/** Custom role create: the role grants nothing until its permission matrix is saved. */
export function RoleCreateConfirmationDialog({
    open,
    onOpenChange,
    role,
    processing,
    errors,
    onConfirm,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    role: RoleCreateReview;
    processing: boolean;
    errors: string[];
    onConfirm: () => void;
}) {
    const domainLabel = role.domain === 'internal' ? 'Internal' : 'Customer';

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone="create"
            size="compact"
            title={`Confirm New ${domainLabel} Role`}
            description="Creates a custom role. It grants no permissions until they are saved on the role page."
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The role"
                        errors={errors}
                    />
                ) : undefined
            }
            onConfirm={onConfirm}
        >
            <RoleSection
                role={[
                    { label: 'Domain', value: domainLabel },
                    { label: 'Role Name', value: role.name || '—' },
                    {
                        label: 'Description',
                        value: role.description || '—',
                        span: 'full',
                    },
                ]}
            />
            <ConfirmationNotice
                tone="info"
                title="What happens next"
                items={[
                    'The role appears in assignment lists with no permissions.',
                    'Permission changes are reviewed separately before they take effect.',
                ]}
                testId="confirmation-consequences"
            />
        </ConfirmationDialog>
    );
}
