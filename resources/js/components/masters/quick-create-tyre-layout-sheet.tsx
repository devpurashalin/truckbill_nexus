import { FormConfirmationDialog } from '@/components/form-confirmation/form-confirmation-dialog';
import type { FieldReview } from '@/components/form-confirmation/types';
import {
    TyreLayoutFormFields,
    type TyreAxleDraft,
} from '@/components/masters/tyre-layout-form-fields';
import { QuickAddSheet } from '@/components/quick-add-sheet';
import { getCsrfToken } from '@/lib/csrf';
import { useMemo, useState } from 'react';

export type QuickCreatedTyreLayout = {
    id: string;
    name: string;
};

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    storeUrl: string;
    onCreated: (layout: QuickCreatedTyreLayout) => void;
};

const defaultAxles = (): TyreAxleDraft[] => [
    { sequence: 1, configuration: 'single' },
    { sequence: 2, configuration: 'dual' },
    { sequence: 3, configuration: 'dual' },
];

export function QuickCreateTyreLayoutSheet({
    open,
    onOpenChange,
    storeUrl,
    onCreated,
}: Props) {
    const [name, setName] = useState('');
    const [spareTyreCount, setSpareTyreCount] = useState(1);
    const [axles, setAxles] = useState<TyreAxleDraft[]>(defaultAxles);
    const [errors, setErrors] = useState<Record<string, string[] | string>>({});
    const [formError, setFormError] = useState<string | null>(null);
    const [processing, setProcessing] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);

    const reviewFields = useMemo<FieldReview[]>(
        () => [
            { label: 'Layout name', value: name },
            { label: 'Axles', value: String(axles.length) },
            { label: 'Spare tyres', value: String(spareTyreCount) },
        ],
        [name, axles.length, spareTyreCount],
    );

    const reset = () => {
        setName('');
        setSpareTyreCount(1);
        setAxles(defaultAxles());
        setErrors({});
        setFormError(null);
        setConfirmOpen(false);
        setProcessing(false);
    };

    const handleOpenChange = (next: boolean) => {
        if (!next) {
            reset();
        }
        onOpenChange(next);
    };

    const openConfirm = () => {
        setFormError(null);
        setErrors({});
        if (name.trim() === '') {
            setFormError('Layout name is required.');
            return;
        }
        if (axles.length === 0) {
            setFormError('Add at least one axle.');
            return;
        }
        setConfirmOpen(true);
    };

    const submit = async () => {
        setProcessing(true);
        setFormError(null);
        setErrors({});

        try {
            const response = await fetch(storeUrl, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-CSRF-TOKEN': getCsrfToken(),
                    'X-XSRF-TOKEN': getCsrfToken(),
                },
                credentials: 'same-origin',
                body: JSON.stringify({
                    name: name.trim(),
                    spare_tyre_count: spareTyreCount,
                    axles,
                }),
            });

            const json = (await response.json().catch(() => null)) as {
                message?: string;
                errors?: Record<string, string[] | string>;
                data?: QuickCreatedTyreLayout;
            } | null;

            if (!response.ok) {
                if (json?.errors) {
                    setErrors(json.errors);
                }
                setFormError(
                    json?.message ??
                        'Could not create tyre layout. Check the form and try again.',
                );
                setConfirmOpen(false);
                setProcessing(false);
                return;
            }

            if (!json?.data?.id || !json.data.name) {
                setFormError(
                    'Tyre layout was created but the response was incomplete.',
                );
                setConfirmOpen(false);
                setProcessing(false);
                return;
            }

            onCreated(json.data);
            handleOpenChange(false);
        } catch {
            setFormError('Network error while creating tyre layout.');
            setConfirmOpen(false);
            setProcessing(false);
        }
    };

    return (
        <>
            <QuickAddSheet
                open={open}
                onOpenChange={handleOpenChange}
                title="Add Tyre Layout"
                description="Configure axles and spare tyres. Position IDs are derived automatically."
                size="standard"
                onSubmit={openConfirm}
                submitLabel="Create Tyre Layout"
                processing={processing}
                formError={formError}
            >
                <TyreLayoutFormFields
                    layoutName={name}
                    spareTyreCount={spareTyreCount}
                    axles={axles}
                    errors={errors}
                    onLayoutNameChange={setName}
                    onSpareTyreCountChange={setSpareTyreCount}
                    onAxlesChange={setAxles}
                />
            </QuickAddSheet>

            <FormConfirmationDialog
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                mode="create"
                title="Create tyre layout?"
                description="Confirm layout name and axle configuration."
                fields={reviewFields}
                processing={processing}
                onConfirm={() => {
                    void submit();
                }}
                confirmLabel={processing ? 'Saving…' : 'Create'}
            />
        </>
    );
}
