import { FormConfirmationDialog } from '@/components/form-confirmation/form-confirmation-dialog';
import type { FieldReview } from '@/components/form-confirmation/types';
import {
    QuickAddField,
    QuickAddGrid,
    QuickAddSheet,
} from '@/components/quick-add-sheet';
import { Input } from '@/components/ui/input';
import { getCsrfToken } from '@/lib/csrf';
import { useMemo, useState } from 'react';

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
    /** Raise stacking order when opened above another sheet. */
    nested?: boolean;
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

function firstError(
    errors: Record<string, string[] | string> | undefined,
    key: string,
): string | undefined {
    const value = errors?.[key];
    if (Array.isArray(value)) {
        return value[0];
    }
    return typeof value === 'string' ? value : undefined;
}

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
    nested = false,
    catalogueOnly = false,
}: Props) {
    const [draft, setDraft] = useState<Draft>(EMPTY);
    const [errors, setErrors] = useState<Record<string, string[] | string>>({});
    const [formError, setFormError] = useState<string | null>(null);
    const [processing, setProcessing] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);

    const reviewFields = useMemo<FieldReview[]>(() => {
        const fields: FieldReview[] = [
            { label: 'State name', value: draft.name },
        ];
        if (!catalogueOnly) {
            fields.push(
                { label: 'State code', value: draft.code },
                { label: 'GST state code', value: draft.gst_code },
                { label: 'Country', value: draft.country_code },
                {
                    label: 'Active',
                    value: draft.is_active ? 'Yes' : 'No',
                },
            );
        }
        return fields;
    }, [catalogueOnly, draft]);

    const reset = () => {
        setDraft(EMPTY);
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

    const update = <K extends keyof Draft>(key: K, value: Draft[K]) => {
        setDraft((current) => ({ ...current, [key]: value }));
    };

    const openConfirm = () => {
        setFormError(null);
        setErrors({});
        setConfirmOpen(true);
    };

    const submit = async () => {
        setProcessing(true);
        setFormError(null);
        setErrors({});

        const payload = catalogueOnly
            ? { name: draft.name.trim() }
            : {
                  name: draft.name.trim(),
                  code: draft.code.trim(),
                  gst_code: draft.gst_code.trim(),
                  country_code: draft.country_code.trim() || 'IN',
                  is_active: draft.is_active,
              };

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
                body: JSON.stringify(payload),
            });

            const json = (await response.json().catch(() => null)) as {
                message?: string;
                errors?: Record<string, string[] | string>;
            } | null;

            if (!response.ok) {
                if (json?.errors) {
                    setErrors(json.errors);
                }
                setFormError(
                    json?.message ??
                        (response.status === 422
                            ? 'Please correct the highlighted fields.'
                            : 'Unable to create state.'),
                );
                setConfirmOpen(false);
                return;
            }

            const created = parseCreatedState(json);
            if (!created) {
                setFormError('State created but response was incomplete.');
                setConfirmOpen(false);
                return;
            }

            onCreated(created);
            handleOpenChange(false);
        } catch {
            setFormError('Unable to create state.');
            setConfirmOpen(false);
        } finally {
            setProcessing(false);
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
                className={nested ? 'z-[80]' : undefined}
                onSubmit={openConfirm}
                submitLabel="Create State"
                processing={processing}
                formError={formError}
            >
                <QuickAddGrid cols={2}>
                    <QuickAddField
                        label="State name"
                        htmlFor="quick-state-name"
                        required
                        error={firstError(errors, 'name')}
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
                                error={firstError(errors, 'code')}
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
                                error={firstError(errors, 'gst_code')}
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
                                error={firstError(errors, 'country_code')}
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

            <FormConfirmationDialog
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                title="Confirm create state"
                description="Review the new state before saving."
                mode="create"
                fields={reviewFields}
                processing={processing}
                onConfirm={() => {
                    void submit();
                }}
            />
        </>
    );
}
