import { Landmark, Wallet } from 'lucide-react';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationSection,
} from '@/components/form-confirmation/confirmation-layout';
import {
    QUICK_ADD_SELECT_CLASS,
    QuickAddField,
    QuickAddGrid,
    QuickAddSection,
    QuickAddSheet,
} from '@/components/quick-add-sheet';
import { Input } from '@/components/ui/input';
import { useQuickAddRequest } from '@/hooks/use-quick-add-request';
import { maskAccountNumber } from '@/lib/account-number-mask';
import { useState } from 'react';

export type QuickCreatedBankCashAccount = {
    id: string;
    name: string;
    account_kind?: string;
};

type Draft = {
    account_kind: 'bank' | 'cash';
    name: string;
    bank_name: string;
    account_number: string;
    ifsc: string;
    account_holder_name: string;
};

const EMPTY: Draft = {
    account_kind: 'bank',
    name: '',
    bank_name: '',
    account_number: '',
    ifsc: '',
    account_holder_name: '',
};

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    storeUrl: string;
    onCreated: (account: QuickCreatedBankCashAccount) => void;
};

function parseCreatedAccount(
    json: unknown,
): QuickCreatedBankCashAccount | null {
    if (!json || typeof json !== 'object') {
        return null;
    }

    const payload = json as { data?: QuickCreatedBankCashAccount };
    if (!payload.data?.id || !payload.data.name) {
        return null;
    }

    return {
        id: payload.data.id,
        name: payload.data.name,
        account_kind: payload.data.account_kind,
    };
}

/**
 * Branch Bank/Cash account quick-create for voucher and expense forms.
 */
export function QuickCreateBankCashSheet({
    open,
    onOpenChange,
    storeUrl,
    onCreated,
}: Props) {
    const [draft, setDraft] = useState<Draft>(EMPTY);
    const [formError, setFormError] = useState<string | null>(null);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const request = useQuickAddRequest('account');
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
            setFormError('Name is required.');
            return;
        }
        if (
            draft.account_kind === 'bank' &&
            draft.account_number.trim() === ''
        ) {
            setFormError('Bank account number is required.');
            return;
        }
        setConfirmOpen(true);
    };

    const submit = async () => {
        const payload: Record<string, string> = {
            account_kind: draft.account_kind,
            name: draft.name.trim(),
            remark: 'Quick create bank/cash account',
        };
        if (draft.account_kind === 'bank') {
            if (draft.bank_name.trim() !== '') {
                payload.bank_name = draft.bank_name.trim();
            }
            if (draft.account_number.trim() !== '') {
                payload.account_number = draft.account_number.trim();
            }
            if (draft.ifsc.trim() !== '') {
                payload.ifsc = draft.ifsc.trim();
            }
            if (draft.account_holder_name.trim() !== '') {
                payload.account_holder_name = draft.account_holder_name.trim();
            }
        }

        const created = await request.create(
            storeUrl,
            payload,
            parseCreatedAccount,
        );
        if (created) {
            onCreated(created);
            handleOpenChange(false);
        }
    };

    const isBank = draft.account_kind === 'bank';

    return (
        <>
            <QuickAddSheet
                open={open}
                onOpenChange={handleOpenChange}
                title="Add Bank / Cash Account"
                description="Create an account without leaving this form. Full account numbers are masked after save."
                size="standard"
                onSubmit={openConfirm}
                submitLabel="Create Account"
                processing={request.processing}
                formError={formError ?? request.failure?.message}
            >
                <QuickAddSection title="Account Information">
                    <QuickAddGrid cols={2}>
                        <QuickAddField
                            label="Account Type"
                            htmlFor="bank-cash-kind"
                            required
                            error={errors.account_kind}
                        >
                            <select
                                id="bank-cash-kind"
                                className={QUICK_ADD_SELECT_CLASS}
                                value={draft.account_kind}
                                onChange={(event) =>
                                    update(
                                        'account_kind',
                                        event.target.value as 'bank' | 'cash',
                                    )
                                }
                            >
                                <option value="bank">Bank</option>
                                <option value="cash">Cash</option>
                            </select>
                        </QuickAddField>
                        <QuickAddField
                            label="Account Name"
                            htmlFor="bank-cash-name"
                            required
                            error={errors.name}
                        >
                            <Input
                                id="bank-cash-name"
                                value={draft.name}
                                onChange={(event) =>
                                    update('name', event.target.value)
                                }
                                autoFocus
                            />
                        </QuickAddField>

                        {isBank ? (
                            <>
                                <QuickAddField
                                    label="Bank Name"
                                    htmlFor="bank-cash-bank-name"
                                    error={errors.bank_name}
                                >
                                    <Input
                                        id="bank-cash-bank-name"
                                        value={draft.bank_name}
                                        onChange={(event) =>
                                            update(
                                                'bank_name',
                                                event.target.value,
                                            )
                                        }
                                    />
                                </QuickAddField>
                                <QuickAddField
                                    label="Account Holder"
                                    htmlFor="bank-cash-holder"
                                    error={errors.account_holder_name}
                                >
                                    <Input
                                        id="bank-cash-holder"
                                        value={draft.account_holder_name}
                                        onChange={(event) =>
                                            update(
                                                'account_holder_name',
                                                event.target.value,
                                            )
                                        }
                                    />
                                </QuickAddField>
                                <QuickAddField
                                    label="Account Number"
                                    htmlFor="bank-cash-account-number"
                                    required
                                    error={errors.account_number}
                                >
                                    <Input
                                        id="bank-cash-account-number"
                                        value={draft.account_number}
                                        autoComplete="off"
                                        onChange={(event) =>
                                            update(
                                                'account_number',
                                                event.target.value,
                                            )
                                        }
                                    />
                                </QuickAddField>
                                <QuickAddField
                                    label="IFSC"
                                    htmlFor="bank-cash-ifsc"
                                    error={errors.ifsc}
                                >
                                    <Input
                                        id="bank-cash-ifsc"
                                        value={draft.ifsc}
                                        onChange={(event) =>
                                            update('ifsc', event.target.value)
                                        }
                                    />
                                </QuickAddField>
                            </>
                        ) : null}
                    </QuickAddGrid>
                </QuickAddSection>
            </QuickAddSheet>

            <ConfirmationDialog
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                tone="create"
                size="compact"
                title="Confirm Bank / Cash Account"
                description="Create this account and select it on the form."
                processing={request.processing}
                error={
                    request.failure ? (
                        <ConfirmationErrorSummary
                            subject="The account"
                            errors={request.failure.messages}
                        />
                    ) : undefined
                }
                onConfirm={() => {
                    void submit();
                }}
            >
                <ConfirmationSection
                    title="Account Information"
                    icon={isBank ? Landmark : Wallet}
                    tone="financial"
                    aside={
                        <ConfirmationBadge
                            tone={isBank ? 'info' : 'success'}
                            testId="account-kind"
                        >
                            {isBank ? 'Bank Account' : 'Cash Account'}
                        </ConfirmationBadge>
                    }
                >
                    <ConfirmationInfoGrid
                        items={[
                            {
                                label: 'Account Name',
                                value: draft.name.trim(),
                                span: 'full',
                            },
                            ...(isBank
                                ? [
                                      {
                                          label: 'Bank Name',
                                          value: draft.bank_name.trim() || null,
                                      },
                                      {
                                          label: 'Account Holder',
                                          value:
                                              draft.account_holder_name.trim() ||
                                              null,
                                      },
                                      {
                                          label: 'Account Number',
                                          value: maskAccountNumber(
                                              draft.account_number,
                                          ),
                                      },
                                      {
                                          label: 'IFSC',
                                          value:
                                              draft.ifsc.trim().toUpperCase() ||
                                              null,
                                      },
                                  ]
                                : []),
                        ]}
                    />
                </ConfirmationSection>
            </ConfirmationDialog>
        </>
    );
}
