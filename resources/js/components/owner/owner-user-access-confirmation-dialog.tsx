import { UserRound } from 'lucide-react';
import { ConfirmationDataTable } from '@/components/form-confirmation/confirmation-data-table';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationNotice,
    ConfirmationSection,
} from '@/components/form-confirmation/confirmation-layout';

export type OwnerUserAccessRow = {
    company: string;
    branch: string;
    role: string;
};

const ACCESS_PAGE_SIZE = 6;

/** Owner grant of branch roles to a new or existing Customer identity (Rules §49 access change). */
export function OwnerUserAccessConfirmationDialog({
    open,
    onOpenChange,
    name,
    email,
    access,
    processing,
    errors,
    onConfirm,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    name: string;
    email: string;
    access: OwnerUserAccessRow[];
    processing: boolean;
    errors: string[];
    onConfirm: () => void;
}) {
    const companyCount = new Set(access.map((row) => row.company)).size;

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone="create"
            size={access.length > ACCESS_PAGE_SIZE ? 'large' : 'medium'}
            title="Confirm User Access"
            description={`${access.length} branch role${access.length === 1 ? '' : 's'} across ${companyCount} compan${companyCount === 1 ? 'y' : 'ies'}.`}
            confirmLabel="Grant Access"
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="User access"
                        errors={errors}
                    />
                ) : undefined
            }
            onConfirm={onConfirm}
        >
            <ConfirmationSection
                title="Identity"
                icon={UserRound}
                tone="business"
            >
                <ConfirmationInfoGrid
                    items={[
                        { label: 'Name', value: name || '—' },
                        { label: 'Email', value: email },
                    ]}
                />
            </ConfirmationSection>
            <ConfirmationDataTable
                testId="owner-user-access-table"
                caption="Branch role assignments"
                columns={[
                    {
                        key: 'company',
                        header: 'Company',
                        render: (row) => row.company,
                    },
                    {
                        key: 'branch',
                        header: 'Branch',
                        render: (row) => row.branch,
                    },
                    { key: 'role', header: 'Role', render: (row) => row.role },
                ]}
                rows={access}
                rowKey={(row, index) => `${row.company}-${row.branch}-${index}`}
                pageSize={ACCESS_PAGE_SIZE}
            />
            <ConfirmationNotice
                tone="info"
                items={[
                    'Only the branches listed are granted; there is no automatic all-branch access.',
                    'A new identity is invited through TruckBill account initialization; no password is issued from this screen.',
                ]}
            />
        </ConfirmationDialog>
    );
}
