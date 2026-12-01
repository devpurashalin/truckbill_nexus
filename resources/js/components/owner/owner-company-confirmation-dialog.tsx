import { Building2, Landmark } from 'lucide-react';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationNotice,
    ConfirmationSection,
} from '@/components/form-confirmation/confirmation-layout';
import type { ConfirmationInfoItem } from '@/components/form-confirmation/confirmation-layout';

export type OwnerCompanyReview = {
    identity: ConfirmationInfoItem[];
    tax: ConfirmationInfoItem[];
    contact: ConfirmationInfoItem[];
    setup: ConfirmationInfoItem[];
    bank: ConfirmationInfoItem[] | null;
};

/** Owner company create: legal identity, tax, contact and optional opening bank. */
export function OwnerCompanyConfirmationDialog({
    open,
    onOpenChange,
    review,
    processing,
    errors,
    onConfirm,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    review: OwnerCompanyReview;
    processing: boolean;
    errors: string[];
    onConfirm: () => void;
}) {
    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone="create"
            size="large"
            title="Confirm New Company"
            description="Creates a company workspace. An eligible first company receives the applicable trial."
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The company"
                        errors={errors}
                    />
                ) : undefined
            }
            onConfirm={onConfirm}
        >
            <div className="grid gap-3 lg:grid-cols-2">
                <ConfirmationSection
                    title="Company"
                    icon={Building2}
                    tone="business"
                >
                    <ConfirmationInfoGrid columns={2} items={review.identity} />
                </ConfirmationSection>
                <ConfirmationSection title="Tax" icon={Landmark}>
                    <ConfirmationInfoGrid columns={2} items={review.tax} />
                </ConfirmationSection>
                <ConfirmationSection title="Contact" icon={Building2}>
                    <ConfirmationInfoGrid columns={2} items={review.contact} />
                </ConfirmationSection>
                <ConfirmationSection title="Workspace" icon={Building2}>
                    <ConfirmationInfoGrid columns={1} items={review.setup} />
                </ConfirmationSection>
            </div>
            {review.bank ? (
                <ConfirmationSection
                    title="Opening bank account"
                    icon={Landmark}
                >
                    <ConfirmationInfoGrid columns={3} items={review.bank} />
                </ConfirmationSection>
            ) : null}
            <ConfirmationNotice
                tone="info"
                title="What happens next"
                items={[
                    'The company workspace is created for the signed-in owner.',
                    'A trial subscription is applied only when this owner is eligible.',
                ]}
                testId="confirmation-consequences"
            />
        </ConfirmationDialog>
    );
}
