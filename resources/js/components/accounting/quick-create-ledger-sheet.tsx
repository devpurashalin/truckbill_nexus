import { useState } from 'react';
import {
    QUICK_ADD_SELECT_CLASS,
    QuickAddField,
    QuickAddGrid,
    QuickAddSheet,
} from '@/components/quick-add-sheet';
import { Input } from '@/components/ui/input';

type AccountGroup = { id: string; name: string; nature: string };

function billReferenceForGroup(name: string): 'receivable' | 'payable' | null {
    if (name === 'Sundry Debtors') {
        return 'receivable';
    }

    if (name === 'Sundry Creditors') {
        return 'payable';
    }

    return null;
}

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    storeUrl: string;
    accountGroups: AccountGroup[];
    onCreated: (ledger: {
        id: string;
        name: string;
        bill_reference: 'receivable' | 'payable' | null;
    }) => void;
};

export function QuickCreateLedgerSheet({
    open,
    onOpenChange,
    storeUrl,
    accountGroups,
    onCreated,
}: Props) {
    const [name, setName] = useState('');
    const [accountGroupId, setAccountGroupId] = useState(
        accountGroups[0]?.id ?? '',
    );
    const [error, setError] = useState<string | null>(null);
    const [fieldErrors, setFieldErrors] = useState<
        Partial<Record<'name' | 'account_group_id', string>>
    >({});
    const [processing, setProcessing] = useState(false);

    const reset = () => {
        setName('');
        setAccountGroupId(accountGroups[0]?.id ?? '');
        setError(null);
        setFieldErrors({});
    };

    const submit = async () => {
        setProcessing(true);
        setError(null);
        setFieldErrors({});
        try {
            const token = (
                document.querySelector(
                    'meta[name="csrf-token"]',
                ) as HTMLMetaElement | null
            )?.content;
            const response = await fetch(storeUrl, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(token ? { 'X-CSRF-TOKEN': token } : {}),
                },
                body: JSON.stringify({
                    name,
                    account_group_id: accountGroupId,
                }),
            });
            const json = (await response.json()) as {
                data?: { id: string; name: string };
                message?: string;
                errors?: Record<string, string[]>;
            };
            if (!response.ok) {
                const nameError = json.errors?.name?.[0];
                const groupError = json.errors?.account_group_id?.[0];
                setFieldErrors({
                    name: nameError,
                    account_group_id: groupError,
                });
                if (!nameError && !groupError) {
                    setError(json.message ?? 'Unable to create ledger.');
                }
                return;
            }
            if (json.data) {
                const groupName =
                    accountGroups.find((group) => group.id === accountGroupId)
                        ?.name ?? '';
                onCreated({
                    ...json.data,
                    bill_reference: billReferenceForGroup(groupName),
                });
                reset();
                onOpenChange(false);
            }
        } catch {
            setError('Unable to create ledger.');
        } finally {
            setProcessing(false);
        }
    };

    return (
        <QuickAddSheet
            open={open}
            onOpenChange={(next) => {
                if (!next) {
                    reset();
                }
                onOpenChange(next);
            }}
            title="Add Ledger"
            description="Create a ledger without leaving the voucher form."
            size="compact"
            className="z-[200]"
            onSubmit={() => void submit()}
            submitLabel="Create Ledger"
            processing={processing}
            submitDisabled={name.trim() === '' || accountGroupId === ''}
            formError={error}
        >
            <QuickAddGrid cols={1}>
                <QuickAddField
                    label="Ledger Name"
                    htmlFor="quick-ledger-name"
                    required
                    error={fieldErrors.name}
                    errorId="quick-ledger-name-error"
                >
                    <Input
                        id="quick-ledger-name"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        aria-invalid={fieldErrors.name ? true : undefined}
                        aria-describedby={
                            fieldErrors.name
                                ? 'quick-ledger-name-error'
                                : undefined
                        }
                        autoFocus
                    />
                </QuickAddField>
                <QuickAddField
                    label="Account Group"
                    htmlFor="quick-ledger-group"
                    required
                    error={fieldErrors.account_group_id}
                    errorId="quick-ledger-group-error"
                >
                    <select
                        id="quick-ledger-group"
                        className={QUICK_ADD_SELECT_CLASS}
                        value={accountGroupId}
                        aria-invalid={
                            fieldErrors.account_group_id ? true : undefined
                        }
                        aria-describedby={
                            fieldErrors.account_group_id
                                ? 'quick-ledger-group-error'
                                : undefined
                        }
                        onChange={(event) =>
                            setAccountGroupId(event.target.value)
                        }
                    >
                        {accountGroups.map((group) => (
                            <option key={group.id} value={group.id}>
                                {group.name}
                            </option>
                        ))}
                    </select>
                </QuickAddField>
            </QuickAddGrid>
        </QuickAddSheet>
    );
}
