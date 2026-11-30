import { FormConfirmationDialog } from '@/components/form-confirmation/form-confirmation-dialog';
import type {
    FieldReview,
    FieldReviewSection,
} from '@/components/form-confirmation/types';
import type { PayeeProfile } from '@/components/lorry-receipts/use-payee-tds-preview';
import { formatAmount } from '@/lib/display-format';

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    truckNumber: string;
    payToType: 'owner' | 'agency';
    payeeName: string;
    payeeContact?: string | null;
    /** Party Master profile from the TDS preview; null while loading. */
    payee?: PayeeProfile | null;
    /** Formatted applicable TDS rate from the TDS preview ('—' when unknown). */
    tdsRateLabel?: string;
    /** Party Master declaration flag; null when not recorded. */
    declarationReceived?: boolean | null;
    partyEditUrl?: string | null;
    onRefreshPayee?: () => void;
    onConfirm: () => void;
    onCancel: () => void;
};

const DECLARATION_NOT_SUBMITTED_WARNING =
    'Declaration Not Submitted — the selected Truck Owner has not submitted the TDS declaration. Applicable TDS will be deducted as per the configured TDS rules. You may still confirm this Payee.';

function present(
    label: string,
    value: string | null | undefined,
    extra: Omit<FieldReview, 'label' | 'value'> = {},
): FieldReview[] {
    return value && value.trim() !== '' && value.trim() !== '—'
        ? [{ label, value: value.trim(), ...extra }]
        : [];
}

function cityAndState(payee: PayeeProfile | null | undefined): string | null {
    const parts = [payee?.city, payee?.state].filter((part): part is string =>
        Boolean(part && part.trim() !== ''),
    );

    return parts.length > 0 ? parts.join(', ') : null;
}

/** Pay To confirmation with the Party Master profile — independent of final Bilty submit confirmation. */
export function PayeeConfirmationDialog({
    open,
    onOpenChange,
    truckNumber,
    payToType,
    payeeName,
    payeeContact,
    payee,
    tdsRateLabel,
    declarationReceived = null,
    partyEditUrl,
    onRefreshPayee,
    onConfirm,
    onCancel,
}: Props) {
    const bank = payee?.bank ?? null;
    const declarationMissing = declarationReceived === false;
    const sections: FieldReviewSection[] = [
        {
            title: 'General Information',
            fields: [
                ...present('Party Name', payee?.name ?? payeeName),
                ...present('Party Short Name', payee?.short_name),
                ...present(
                    'Payee Type',
                    payToType === 'owner' ? 'Owner' : 'Agency',
                ),
                ...present('Contact Person', payee?.contact_person),
                ...present(
                    'Contact Number',
                    payee?.contact_number ?? payeeContact,
                ),
                ...present('City and State', cityAndState(payee)),
                ...present('Truck Number', truckNumber),
            ],
        },
        {
            title: 'Tax Information',
            fields: [
                ...present('PAN', payee?.pan),
                ...present(
                    'PAN Status',
                    payee?.pan_status === 'active'
                        ? 'Active'
                        : payee?.pan_status === 'inactive'
                          ? 'Inactive'
                          : null,
                ),
                ...present(
                    'Declaration Received',
                    declarationReceived === null
                        ? null
                        : declarationReceived
                          ? 'Yes'
                          : 'No',
                ),
                ...present('Goods Vehicle Count', payee?.goods_vehicles_count),
                ...present('Applicable TDS Rate', tdsRateLabel),
            ],
        },
        {
            title: 'Bank Details',
            fields: [
                ...present('Bank Name', bank?.bank_name),
                ...present('Account Holder Name', bank?.account_holder_name),
                ...present('Account Number', bank?.account_number),
                ...present('IFSC Code', bank?.ifsc),
                ...present('Bank Short Name', bank?.bank_short_name),
                ...present('Beneficiary ID', bank?.beneficiary_id),
            ],
        },
        {
            title: 'Financial Information',
            fields: present(
                'Available Book Balance',
                payee?.available_book_balance
                    ? formatAmount(payee.available_book_balance)
                    : null,
            ),
        },
    ].filter((section) => section.fields.length > 0);

    return (
        <FormConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            size="large"
            mode="create"
            title="Confirm Pay To?"
            description="This Payee will be used for Lorry Hire and transporter payments on this Bilty."
            confirmLabel="Confirm Payee"
            onConfirm={onConfirm}
            onCancel={onCancel}
            warnings={
                declarationMissing && payToType === 'owner'
                    ? [DECLARATION_NOT_SUBMITTED_WARNING]
                    : []
            }
            secondaryConfirmLabel={
                declarationMissing && partyEditUrl
                    ? 'Update declaration'
                    : undefined
            }
            onSecondaryConfirm={
                declarationMissing && partyEditUrl
                    ? () => {
                          const popup = window.open(
                              partyEditUrl,
                              'truckbill-party-edit',
                              'noopener',
                          );
                          if (!popup) {
                              window.location.assign(partyEditUrl);
                              return;
                          }
                          const timer = window.setInterval(() => {
                              if (popup.closed) {
                                  window.clearInterval(timer);
                                  onRefreshPayee?.();
                              }
                          }, 600);
                      }
                    : undefined
            }
            sections={sections}
        />
    );
}
