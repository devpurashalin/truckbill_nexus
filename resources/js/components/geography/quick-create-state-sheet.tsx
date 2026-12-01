import { Map as MapIcon } from 'lucide-react';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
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
import { Input } from '@/components/ui/input';
import { useQuickAddRequest } from '@/hooks/use-quick-add-request';
import { useState } from 'react';

export type QuickCreatedState = {
    id: string;
    name: string;
    code: string;
    gst_code: string;
};

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    storeUrl: string;
    onCreated: (state: QuickCreatedState) => void;
    /**
     * Customer/operator mode: name only; backend resolves approved India catalogue
     * GST jurisdiction codes. Internal freeform keeps code + GST fields.
     */
    catalogueOnly?: boolean;
};

type Draft = {
    name: string;
    code: string;
    gst_code: string;
    country_code: string;
    is_active: boolean;
};

const EMPTY: Draft = {
    name: '',
    code: '',
    gst_code: '',
    country_code: 'IN',
    is_active: true,
};

function parseCreatedState(json: unknown): QuickCreatedState | null {
    if (typeof json !== 'object' || json === null) {
        return null;
    }
    const record = json as {
        data?: QuickCreatedState;
        id?: string;
        name?: string;
        code?: string;
        gst_code?: string;
    };
    const row = record.data ?? record;
    if (
        typeof row.id !== 'string' ||
        typeof row.name !== 'string' ||
        typeof row.code !== 'string' ||
        typeof row.gst_code !== 'string'
    ) {
        return null;
    }
    return {
        id: row.id,
        name: row.name,
        code: row.code,
        gst_code: row.gst_code,
    };
}

/**
 * Platform State quick-create for geography selectors and admin register.
 */
export function QuickCreateStateSheet({
    open,
    onOpenChange,
    storeUrl,
    onCreated,
    catalogueOnly = false,
}: Props) {
    const [draft, setDraft] = useState<Draft>(EMPTY);
    const [formError, setFormError] = useState<string | null>(null);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const request = useQuickAddRequest('state');
    const errors = request.fieldErrors;

    const reset = () => {
        setDraft(EMPTY);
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

    const update = <K extends keyof Draft>(key: K, value: Draft[K]) => {
        setDraft((current) => ({ ...current, [key]: value }));
    };

    const openConfirm = () => {
        setFormError(null);
        request.reset();
        if (draft.name.trim() === '') {
            setFormError('State name is required.');
            return;
        }
        setConfirmOpen(true);
    };

    const submit = async () => {
        const payload = catalogueOnly
            ? { name: draft.name.trim() }
            : {
                  name: draft.name.trim(),
                  code: draft.code.trim(),
                  gst_code: draft.gst_code.trim(),
                  country_code: draft.country_code.trim() || 'IN',
                  is_active: draft.is_active,
              };

        const created = await request.create(
            storeUrl,
            payload,
            parseCreatedState,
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
                title="Add State"
                description={
                    catalogueOnly
                        ? 'Add an approved Indian State or Union Territory. GST jurisdiction codes are assigned from the official catalogue.'
                        : 'Create a platform state record. It becomes available in geography selectors immediately.'
                }
                size="compact"
                onSubmit={openConfirm}
                submitLabel="Create State"
                processing={request.processing}
                formError={formError ?? request.failure?.message}
            >
                <QuickAddGrid cols={2}>
                    <QuickAddField
                        label="State name"
                        htmlFor="quick-state-name"
                        required
                        error={errors.name}
                        className="col-span-full"
                    >
                        <Input
                            id="quick-state-name"
                            value={draft.name}
                            onChange={(event) =>
                                update('name', event.target.value)
                            }
                            required
                            maxLength={120}
                            autoFocus
                        />
                    </QuickAddField>
                    {!catalogueOnly ? (
                        <>
                            <QuickAddField
                                label="State code"
                                htmlFor="quick-state-code"
                                required
                                error={errors.code}
                            >
                                <Input
                                    id="quick-state-code"
                                    value={draft.code}
                                    onChange={(event) =>
                                        update('code', event.target.value)
                                    }
                                    required
                                    maxLength={16}
                                    className="font-mono uppercase"
                                />
                            </QuickAddField>
                            <QuickAddField
                                label="GST state code"
                                htmlFor="quick-state-gst"
                                required
                                error={errors.gst_code}
                            >
                                <Input
                                    id="quick-state-gst"
                                    value={draft.gst_code}
                                    onChange={(event) =>
                                        update('gst_code', event.target.value)
                                    }
                                    required
                                    maxLength={8}
                                    className="font-mono"
                                    placeholder="24"
                                />
                            </QuickAddField>
                            <QuickAddField
                                label="Country"
                                htmlFor="quick-state-country"
                                error={errors.country_code}
                            >
                                <Input
                                    id="quick-state-country"
                                    value={draft.country_code}
                                    onChange={(event) =>
                                        update(
                                            'country_code',
                                            event.target.value,
                                        )
                                    }
                                    maxLength={2}
                                    className="font-mono uppercase"
                                />
                            </QuickAddField>
                            <label className="flex items-center gap-2 self-end pb-2 text-sm">
                                <input
                                    type="checkbox"
                                    checked={draft.is_active}
                                    onChange={(event) =>
                                        update(
                                            'is_active',
                                            event.target.checked,
                                        )
                                    }
                                    className="size-4 rounded border border-input"
                                />
                                Active
                            </label>
                        </>
                    ) : null}
                </QuickAddGrid>
            </QuickAddSheet>

            <ConfirmationDialog
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                tone="create"
                size="compact"
                title="Confirm State"
                description="Create this state and select it on the form."
                processing={request.processing}
                error={
                    request.failure ? (
                        <ConfirmationErrorSummary
                            subject="The state"
                            errors={request.failure.messages}
                        />
                    ) : undefined
                }
                onConfirm={() => {
                    void submit();
                }}
            >
                <ConfirmationSection
                    title="State"
                    icon={MapIcon}
                    tone="route"
                    aside={
                        catalogueOnly ? null : (
                            <ConfirmationBadge
                                tone={draft.is_active ? 'success' : 'neutral'}
                            >
                                {draft.is_active ? 'Active' : 'Inactive'}
                            </ConfirmationBadge>
                        )
                    }
                >
                    <ConfirmationInfoGrid
                        columns={catalogueOnly ? 1 : 3}
                        items={[
                            {
                                label: 'State Name',
                                value: draft.name.trim(),
                                span: 'full',
                            },
                            ...(catalogueOnly
                                ? []
                                : [
                                      {
                                          label: 'State Code',
                                          value: draft.code
                                              .trim()
                                              .toUpperCase(),
                                      },
                                      {
                                          label: 'GST State Code',
                                          value: draft.gst_code.trim(),
                                      },
                                      {
                                          label: 'Country',
                                          value:
                                              draft.country_code
                                                  .trim()
                                                  .toUpperCase() || 'IN',
                                      },
                                  ]),
                        ]}
                    />
                    {catalogueOnly ? (
                        <p className="mt-2 text-xs text-muted-foreground">
                            GST jurisdiction codes are assigned from the
                            official India catalogue.
                        </p>
                    ) : null}
                </ConfirmationSection>
            </ConfirmationDialog>
        </>
    );
}
