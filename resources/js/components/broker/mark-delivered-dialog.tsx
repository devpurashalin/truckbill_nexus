import { useForm } from '@inertiajs/react';
import { complete } from '@/actions/App/Http/Controllers/Branch/BrokerDeliveryController';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    lorryReceiptId: string;
    lrNumber: string | null;
    /** Yes: continue in the Memo / POD dialog, which delivers and assigns together. */
    onAssignMemoPod: () => void;
};

/** Mark as Delivered: Memo / POD details are optional, so the operator picks the path. */
export function MarkDeliveredDialog({
    open,
    onOpenChange,
    lorryReceiptId,
    lrNumber,
    onAssignMemoPod,
}: Props) {
    const form = useForm<Record<string, never>>({});

    const close = (next: boolean) => {
        if (!next) {
            form.clearErrors();
        }
        onOpenChange(next);
    };

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={close}
            tone="delivery"
            size="medium"
            title="Mark as Delivered"
            description={`Do you have the POD / Memo details available${lrNumber ? ` for Bilty ${lrNumber}` : ''}?`}
            dismissLabel="Cancel"
            secondaryAction={{
                label: 'No — Mark as Delivered',
                onClick: () =>
                    form.post(complete.url(lorryReceiptId), {
                        preserveScroll: true,
                        onSuccess: () => close(false),
                    }),
            }}
            confirmLabel="Yes — Assign POD / Memo"
            onConfirm={onAssignMemoPod}
            processing={form.processing}
            error={form.errors.delivery_date}
        >
            <p
                className="text-sm text-muted-foreground"
                data-testid="mark-delivered-dialog"
            >
                Without them the Bilty is marked Delivered today; the Memo / POD
                can be assigned later from this page.
            </p>
        </ConfirmationDialog>
    );
}
