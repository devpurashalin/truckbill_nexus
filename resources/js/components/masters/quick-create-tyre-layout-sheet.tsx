import {
    TyreLayoutFormFields,
    type TyreAxleDraft,
} from '@/components/masters/tyre-layout-form-fields';
import { TyreLayoutConfirmationDialog } from '@/components/masters/tyre-layout-confirmation-dialog';
import { QuickAddSheet } from '@/components/quick-add-sheet';
import { useQuickAddRequest } from '@/hooks/use-quick-add-request';
import { useState } from 'react';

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

function parseCreatedLayout(json: unknown): QuickCreatedTyreLayout | null {
    const data = (json as { data?: Partial<QuickCreatedTyreLayout> } | null)
        ?.data;

    return data?.id && data.name ? { id: data.id, name: data.name } : null;
}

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
    const [formError, setFormError] = useState<string | null>(null);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const request = useQuickAddRequest('tyre layout');

    const reset = () => {
        setName('');
        setSpareTyreCount(1);
        setAxles(defaultAxles());
        setFormError(null);
        setConfirmOpen(false);
        request.reset();
    };

    const handleOpenChange = (next: boolean) => {
        if (!next) {
            reset();
        }
        onOpenChange(next);
    };

    const openConfirm = () => {
        setFormError(null);
        request.reset();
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
        const created = await request.create(
            storeUrl,
            { name: name.trim(), spare_tyre_count: spareTyreCount, axles },
            parseCreatedLayout,
        );
        if (created) {
            onCreated(created);
            handleOpenChange(false);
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
                processing={request.processing}
                formError={formError ?? request.failure?.message}
            >
                <TyreLayoutFormFields
                    layoutName={name}
                    spareTyreCount={spareTyreCount}
                    axles={axles}
                    errors={request.fieldErrors}
                    onLayoutNameChange={setName}
                    onSpareTyreCountChange={setSpareTyreCount}
                    onAxlesChange={setAxles}
                />
            </QuickAddSheet>

            <TyreLayoutConfirmationDialog
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                name={name.trim()}
                axles={axles}
                spareTyreCount={spareTyreCount}
                processing={request.processing}
                errors={request.failure?.messages ?? []}
                onConfirm={() => {
                    void submit();
                }}
            />
        </>
    );
}
