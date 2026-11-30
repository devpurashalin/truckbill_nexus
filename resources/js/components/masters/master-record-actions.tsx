import { FileText, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { AppIconAction } from '@/components/app-icon-action';
import type { ConfirmationInfoItem } from '@/components/form-confirmation/confirmation-layout';
import {
    errorMessages,
    useConfirmationVisit,
} from '@/components/form-confirmation/use-confirmation-visit';
import { MasterAuditRemarkDialog } from '@/components/masters/master-audit-remark-dialog';

type DestroyAction = {
    url: string;
    description: string;
    /** Record identification shown in the confirmation (name, number, type). */
    details?: ConfirmationInfoItem[];
    /** Overrides the default soft-delete consequences. */
    consequences?: string[];
};

type Props = {
    /** Singular record noun used in labels, e.g. "vehicle". */
    noun: string;
    editHref?: string | null;
    /** Opens the document drawer when provided; otherwise `documentsHref` is linked. */
    onOpenDocuments?: () => void;
    documentsHref?: string | null;
    destroy?: DestroyAction | null;
};

/**
 * Standard icon-only header actions for master records (Rules §26): Edit, Documents and
 * remark-confirmed soft delete. Pass only actions the viewer is authorized to use.
 */
export function MasterRecordActions({
    noun,
    editHref,
    onOpenDocuments,
    documentsHref,
    destroy,
}: Props) {
    const [deleteOpen, setDeleteOpen] = useState(false);
    const visit = useConfirmationVisit();

    return (
        <>
            {editHref ? (
                <AppIconAction
                    icon={Pencil}
                    label={`Edit ${noun}`}
                    href={editHref}
                    variant="warning"
                    size="sm"
                />
            ) : null}
            {onOpenDocuments || documentsHref ? (
                <AppIconAction
                    icon={FileText}
                    label="Documents"
                    onClick={onOpenDocuments}
                    href={
                        onOpenDocuments
                            ? undefined
                            : (documentsHref ?? undefined)
                    }
                    variant="info"
                    size="sm"
                />
            ) : null}
            {destroy ? (
                <>
                    <AppIconAction
                        icon={Trash2}
                        label={`Delete ${noun}`}
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                            visit.clearErrors();
                            setDeleteOpen(true);
                        }}
                    />
                    <MasterAuditRemarkDialog
                        open={deleteOpen}
                        onOpenChange={setDeleteOpen}
                        title={`Delete ${noun}?`}
                        description={destroy.description}
                        record={
                            destroy.details
                                ? {
                                      subject: `The ${noun}`,
                                      details: destroy.details,
                                  }
                                : undefined
                        }
                        consequences={destroy.consequences}
                        processing={visit.processing}
                        errorMessage={visit.errors.remark}
                        errors={errorMessages(visit.errors, ['remark'])}
                        onConfirm={(remark) =>
                            visit.submit(
                                'delete',
                                destroy.url,
                                { remark },
                                { onSuccess: () => setDeleteOpen(false) },
                            )
                        }
                    />
                </>
            ) : null}
        </>
    );
}
