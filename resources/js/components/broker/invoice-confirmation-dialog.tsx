import { Building2, FileText } from 'lucide-react';
import type { ReactNode } from 'react';
import { ChangeComparisonTable } from '@/components/form-confirmation/change-comparison-table';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationEditRemark,
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationNotice,
    ConfirmationSection,
    type ConfirmationInfoItem,
} from '@/components/form-confirmation/confirmation-layout';
import type { ChangeReview } from '@/components/form-confirmation/types';

export type InvoicePartyReview = {
    name: string | null;
    gstin: string | null;
    address: string | null;
    state: string | null;
};

export type InvoiceConfirmationReview = {
    mode: 'create' | 'edit';
    title: string;
    details: ConfirmationInfoItem[];
    customer: InvoicePartyReview | null;
    /** Shown when totals are calculated only on issue (e.g. custom invoices). */
    totalsNotice?: string;
    changes?: ChangeReview[];
    editRemark?: string;
};

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    review: InvoiceConfirmationReview;
    processing: boolean;
    errors: string[];
    onConfirm: () => void;
    children?: ReactNode;
};

/** Custom invoice create and edit confirmation (Rules §49). */
export function InvoiceConfirmationDialog({
    open,
    onOpenChange,
    review,
    processing,
    errors,
    onConfirm,
    children,
}: Props) {
    const isEdit = review.mode === 'edit';

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone={isEdit ? 'update' : 'create'}
            size={isEdit ? 'large' : 'xl'}
            title={review.title}
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The invoice"
                        errors={errors}
                    />
                ) : undefined
            }
            onConfirm={() => onConfirm()}
        >
            <ConfirmationSection
                title="Invoice"
                icon={FileText}
                tone="business"
            >
                <ConfirmationInfoGrid columns={4} items={review.details} />
            </ConfirmationSection>
            {review.customer ? (
                <ConfirmationSection
                    title="Billing & GST"
                    icon={Building2}
                    tone="neutral"
                >
                    <ConfirmationInfoGrid
                        columns={3}
                        items={[
                            {
                                label: 'Billing Customer',
                                value: review.customer.name,
                            },
                            {
                                label: 'Customer GSTIN',
                                value: review.customer.gstin,
                            },
                            {
                                label: 'Billing Address',
                                value:
                                    [
                                        review.customer.address,
                                        review.customer.state,
                                    ]
                                        .filter(Boolean)
                                        .join(', ') || null,
                            },
                        ]}
                    />
                </ConfirmationSection>
            ) : null}
            {children}
            {isEdit && review.changes ? (
                review.changes.length > 0 ? (
                    <ChangeComparisonTable changes={review.changes} />
                ) : (
                    <p className="text-sm text-muted-foreground">
                        No field changes detected.
                    </p>
                )
            ) : null}
            {review.totalsNotice ? (
                <ConfirmationNotice
                    tone="info"
                    title="Totals"
                    testId="invoice-totals-notice"
                    items={[review.totalsNotice]}
                />
            ) : null}
            {isEdit && review.editRemark !== undefined ? (
                <ConfirmationEditRemark remark={review.editRemark} />
            ) : null}
        </ConfirmationDialog>
    );
}
