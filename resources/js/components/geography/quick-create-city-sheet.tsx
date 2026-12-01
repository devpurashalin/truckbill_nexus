import { Building2 } from 'lucide-react';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationSection,
} from '@/components/form-confirmation/confirmation-layout';
import {
    QuickAddField,
    QuickAddGrid,
    QuickAddSheet,
} from '@/components/quick-add-sheet';
import {
    SearchableCombobox,
    type ComboboxOption,
} from '@/components/searchable-combobox';
import { Input } from '@/components/ui/input';
import { useQuickAddRequest } from '@/hooks/use-quick-add-request';
import { useEffect, useMemo, useState } from 'react';

export type QuickCreatedCity = {
    id: string;
    name: string;
    state_id: string;
    state_name?: string;
};

type GeographyOption = {
    id: string;
    name: string;
};

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    storeUrl: string;
    statesSearchUrl?: string;
    initialStateId?: string;
    initialStateName?: string;
    onCreated: (city: QuickCreatedCity) => void;
};

type Draft = {
    state_id: string;
    state_name: string;
    name: string;
};

function mapStates(json: unknown): ComboboxOption[] {
    const data = (json as { data?: GeographyOption[] })?.data ?? [];
    return data.map((row) => ({ id: row.id, label: row.name }));
}

function parseCreatedCity(json: unknown): QuickCreatedCity | null {
    if (typeof json !== 'object' || json === null) {
        return null;
    }
    const record = json as {
        data?: QuickCreatedCity;
        id?: string;
        name?: string;
        state_id?: string;
        state_name?: string;
    };
    const row = record.data ?? record;
    if (
        typeof row.id !== 'string' ||
        typeof row.name !== 'string' ||
        typeof row.state_id !== 'string'
    ) {
        return null;
    }
    return {
        id: row.id,
        name: row.name,
        state_id: row.state_id,
        state_name:
            typeof row.state_name === 'string' ? row.state_name : undefined,
    };
}

/**
 * Platform City quick-create for geography selectors and admin register.
 */
export function QuickCreateCitySheet({
    open,
    onOpenChange,
    storeUrl,
    statesSearchUrl = '/api/geography/states',
    initialStateId = '',
    initialStateName = '',
    onCreated,
}: Props) {
    const [draft, setDraft] = useState<Draft>({
        state_id: initialStateId,
        state_name: initialStateName,
        name: '',
    });
    const [confirmOpen, setConfirmOpen] = useState(false);
    const request = useQuickAddRequest('city');
    const errors = request.fieldErrors;

    useEffect(() => {
        if (!open) {
            return;
        }
        setDraft((current) => ({
            ...current,
            state_id: initialStateId || current.state_id,
            state_name: initialStateName || current.state_name,
        }));
    }, [open, initialStateId, initialStateName]);

    const stateOptions: ComboboxOption[] = useMemo(() => {
        if (!draft.state_id || !draft.state_name) {
            return [];
        }
        return [{ id: draft.state_id, label: draft.state_name }];
    }, [draft.state_id, draft.state_name]);

    const reset = () => {
        setDraft({
            state_id: '',
            state_name: '',
            name: '',
        });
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
        request.reset();
        setConfirmOpen(true);
    };

    const submit = async () => {
        const payload = {
            state_id: draft.state_id.trim(),
            name: draft.name.trim(),
        };

        const created = await request.create(
            storeUrl,
            payload,
            parseCreatedCity,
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
                title="Add City"
                description="Create a city under the selected state. It becomes available in geography selectors immediately."
                size="compact"
                onSubmit={openConfirm}
                submitLabel="Create City"
                processing={request.processing}
                submitDisabled={
                    draft.state_id === '' || draft.name.trim() === ''
                }
                formError={request.failure?.message}
            >
                <QuickAddGrid cols={2}>
                    <SearchableCombobox
                        id="quick-city-state_id"
                        name="state_id"
                        label="State"
                        options={stateOptions}
                        value={draft.state_id}
                        required
                        error={errors.state_id}
                        searchUrl={statesSearchUrl}
                        mapResponse={mapStates}
                        emptyMessage="No states found."
                        placeholder="Search state…"
                        onValueChange={(id, option) => {
                            setDraft((current) => ({
                                ...current,
                                state_id: id,
                                state_name: option?.label ?? '',
                            }));
                        }}
                    />
                    <QuickAddField
                        label="City name"
                        htmlFor="quick-city-name"
                        required
                        error={errors.name}
                    >
                        <Input
                            id="quick-city-name"
                            value={draft.name}
                            onChange={(event) =>
                                setDraft((current) => ({
                                    ...current,
                                    name: event.target.value,
                                }))
                            }
                            required
                            maxLength={120}
                        />
                    </QuickAddField>
                </QuickAddGrid>
            </QuickAddSheet>

            <ConfirmationDialog
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                tone="create"
                size="compact"
                title="Confirm City"
                description="Create this city and select it on the form."
                processing={request.processing}
                error={
                    request.failure ? (
                        <ConfirmationErrorSummary
                            subject="The city"
                            errors={request.failure.messages}
                        />
                    ) : undefined
                }
                onConfirm={() => {
                    void submit();
                }}
            >
                <ConfirmationSection title="City" icon={Building2} tone="route">
                    <ConfirmationInfoGrid
                        items={[
                            { label: 'City Name', value: draft.name.trim() },
                            { label: 'State', value: draft.state_name },
                        ]}
                    />
                </ConfirmationSection>
            </ConfirmationDialog>
        </>
    );
}
