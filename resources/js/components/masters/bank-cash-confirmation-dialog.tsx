import { Landmark, Wallet } from 'lucide-react';
import { ChangeComparisonTable } from '@/components/form-confirmation/change-comparison-table';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationEditRemark,
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationSection,
} from '@/components/form-confirmation/confirmation-layout';
import type { ChangeReview } from '@/components/form-confirmation/types';
import { maskAccountNumber } from '@/lib/account-number-mask';

export type BankCashReview = {
    kind: 'bank' | 'cash';
    name: string;
    bankName: string;
    accountHolder: string;
    /** Raw number as typed; only the masked form is displayed. */
    accountNumber: string;
    ifsc: string;
    /** `undefined` when the form has no Active toggle. */
    isActive?: boolean;
};

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    account: BankCashReview;
    /** Edit mode: changed fields and the mandatory audit remark. */
    edit?: { changes: ChangeReview[]; remark: string };
    description: string;
    processing: boolean;
    errors: string[];
    onConfirm: () => void;
};

/** Bank / Cash account create (compact, masked number) and edit (changed fields + remark) confirmation (Rules §49). */
export function BankCashConfirmationDialog({
    open,
    onOpenChange,
    account,
    edit,
    description,
    processing,
    errors,
    onConfirm,
}: Props) {
    const isBank = account.kind === 'bank';

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone={edit ? 'update' : 'create'}
            size={edit ? 'medium' : 'compact'}
            title={
                edit
                    ? 'Confirm Bank / Cash Account Update'
                    : 'Confirm Bank / Cash Account'
            }
            description={description}
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The account"
                        errors={errors}
                    />
                ) : undefined
            }
            onConfirm={onConfirm}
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
                            value: account.name,
                            span: 'full',
                        },
                        ...(isBank && !edit
                            ? [
                                  {
                                      label: 'Bank Name',
                                      value: account.bankName || null,
                                  },
                                  {
                                      label: 'Account Holder',
                                      value: account.accountHolder || null,
                                  },
                                  {
                                      label: 'Account Number',
                                      value: maskAccountNumber(
                                          account.accountNumber,
                                      ),
                                  },
                                  {
                                      label: 'IFSC',
                                      value: account.ifsc.toUpperCase() || null,
                                  },
                              ]
                            : []),
                        ...(account.isActive === undefined || edit
                            ? []
                            : [
                                  {
                                      label: 'Status',
                                      value: account.isActive
                                          ? 'Active'
                                          : 'Inactive',
                                  },
                              ]),
                    ]}
                />
            </ConfirmationSection>
            {edit ? (
                <>
                    {edit.changes.length > 0 ? (
                        <ChangeComparisonTable changes={edit.changes} />
                    ) : (
                        <p className="text-sm text-muted-foreground">
                            No field changes detected.
                        </p>
                    )}
                    <ConfirmationEditRemark remark={edit.remark} />
                </>
            ) : null}
        </ConfirmationDialog>
    );
}
