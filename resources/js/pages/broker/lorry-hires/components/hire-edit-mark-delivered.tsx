import { router } from '@inertiajs/react';
import { PackageCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AppIconAction } from '@/components/app-icon-action';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationInfoGrid,
    ConfirmationNotice,
} from '@/components/form-confirmation/confirmation-layout';

type Props = {
    canMarkDelivered: boolean;
    saveInProgress: boolean;
    onProceedToMemo: () => void;
    onSaveThenDeliver: () => void;
    deliverBaseline: string;
    currentPayload: string;
    hireNumber: string | null;
    biltyNumber: string | null;
};

export function HireEditMarkDelivered({
    canMarkDelivered,
    saveInProgress,
    onProceedToMemo,
    onSaveThenDeliver,
    deliverBaseline,
    currentPayload,
    hireNumber,
    biltyNumber,
}: Props) {
    const [unsavedOpen, setUnsavedOpen] = useState(false);
    const unsaved = useMemo(
        () => deliverBaseline !== currentPayload,
        [deliverBaseline, currentPayload],
    );

    if (!canMarkDelivered) {
        return null;
    }

    const openDelivery = () => {
        if (unsaved) {
            setUnsavedOpen(true);

            return;
        }
        onProceedToMemo();
    };

    return (
        <>
            <AppIconAction
                icon={PackageCheck}
                label="Mark as Delivered (Memo / POD)"
                variant="primary"
                size="sm"
                onClick={openDelivery}
            />

            <ConfirmationDialog
                open={unsavedOpen}
                onOpenChange={setUnsavedOpen}
                tone="delivery"
                size="compact"
                title="Unsaved Lorry Hire Changes"
                description="Mark as Delivered continues from the saved Lorry Hire, so decide what happens to your edits first."
                dismissLabel="Keep Editing"
                confirmLabel="Save Changes & Continue"
                processing={saveInProgress}
                secondaryAction={{
                    label: 'Discard & Continue',
                    onClick: () => {
                        setUnsavedOpen(false);
                        router.reload({ onSuccess: onProceedToMemo });
                    },
                }}
                onConfirm={() => {
                    setUnsavedOpen(false);
                    onSaveThenDeliver();
                }}
            >
                <ConfirmationInfoGrid
                    items={[
                        { label: 'Lorry Hire', value: hireNumber ?? '—' },
                        { label: 'Bilty', value: biltyNumber ?? '—' },
                    ]}
                />
                <ConfirmationNotice
                    tone="warning"
                    items={[
                        'Save Changes & Continue saves the edits with the Edit Remark entered on the form, then opens Memo / POD.',
                        'Discard & Continue reloads the saved Lorry Hire and drops every unsaved edit.',
                    ]}
                    testId="hire-unsaved-delivery-options"
                />
            </ConfirmationDialog>
        </>
    );
}
