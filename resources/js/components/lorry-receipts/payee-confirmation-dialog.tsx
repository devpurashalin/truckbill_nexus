import { Building2, Landmark, ReceiptText, Wallet } from 'lucide-react';
import {
    DeclarationBadge,
    PanStatusBadge,
} from '@/components/form-confirmation/confirmation-badges';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import { FinancialValue } from '@/components/form-confirmation/confirmation-financials';
import {
    ConfirmationInfoGrid,
    ConfirmationNotice,
    ConfirmationSection,
    type ConfirmationInfoItem,
} from '@/components/form-confirmation/confirmation-layout';
import type { PayeeProfile } from '@/components/lorry-receipts/use-payee-tds-preview';
import { financialToneClass } from '@/lib/financial-tone';
import { formatQuantity } from '@/lib/display-format';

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

function text(value: string | null | undefined): string | null {
    const trimmed = value?.trim() ?? '';

    return trimmed === '' || trimmed === '—' ? null : trimmed;
}

function cityAndState(payee: PayeeProfile | null | undefined): string | null {
    const parts = [payee?.city, payee?.state].filter((part): part is string =>
        Boolean(part && part.trim() !== ''),
    );

    return parts.length > 0 ? parts.join(', ') : null;
}

function openPartyEdit(url: string, onClosed?: () => void): void {
    const popup = window.open(url, 'truckbill-party-edit', 'noopener');
    if (!popup) {
        window.location.assign(url);
        return;
    }
    const timer = window.setInterval(() => {
        if (popup.closed) {
            window.clearInterval(timer);
            onClosed?.();
        }
    }, 600);
}

/** Pay To confirmation (Rules §44 / §49): General, Tax, Bank and Financial panels from the Party Master. */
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
    const tdsRate = text(tdsRateLabel);

    const general: ConfirmationInfoItem[] = [
        {
            label: 'Party Name',
            value: text(payee?.name ?? payeeName),
            span: 'full',
        },
        { label: 'Short Name', value: text(payee?.short_name) },
        {
            label: 'Payee Type',
            value: payToType === 'owner' ? 'Owner' : 'Agency',
        },
        { label: 'Associated Truck', value: text(truckNumber) },
        { label: 'Contact Person', value: text(payee?.contact_person) },
        {
            label: 'Contact Number',
            value: text(payee?.contact_number ?? payeeContact),
        },
        {
            label: 'Address',
            value: text(
                [payee?.address, cityAndState(payee)]
                    .filter(Boolean)
                    .join(', '),
            ),
            span: 'full',
        },
    ];
    const tax: ConfirmationInfoItem[] = [
        { label: 'PAN', value: text(payee?.pan) },
        {
            label: 'PAN Status',
            value: payee?.pan_status ? (
                <PanStatusBadge status={payee.pan_status} />
            ) : null,
        },
        {
            label: 'Declaration Received',
            value:
                declarationReceived === null ? null : (
                    <DeclarationBadge received={declarationReceived} />
                ),
        },
        {
            label: 'Vehicle Count',
            value: payee?.goods_vehicles_count
                ? formatQuantity(payee.goods_vehicles_count)
                : null,
        },
        {
            label: 'Applicable TDS',
            value: tdsRate ? (
                <span
                    className={`text-base font-bold tabular-nums ${financialToneClass.warning}`}
                    data-testid="payee-tds-rate"
                >
                    {tdsRate}
                </span>
            ) : null,
            span: 'full',
        },
    ];
    const bankItems: ConfirmationInfoItem[] = [
        { label: 'Bank Name', value: text(bank?.bank_name) },
        { label: 'Account Holder', value: text(bank?.account_holder_name) },
        { label: 'Account Number', value: text(bank?.account_number) },
        { label: 'IFSC Code', value: text(bank?.ifsc) },
        { label: 'Bank Short Name', value: text(bank?.bank_short_name) },
        { label: 'Beneficiary ID', value: text(bank?.beneficiary_id) },
    ];
    const hasValues = (items: ConfirmationInfoItem[]) =>
        items.some((item) => item.value !== null && item.value !== undefined);
    const bookBalance = payee?.available_book_balance ?? null;

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone="create"
            size="large"
            title="Confirm Pay To"
            description="This Payee will be used for Lorry Hire and transporter payments on this Bilty."
            confirmLabel="Confirm Payee"
            onConfirm={() => onConfirm()}
            onDismiss={onCancel}
            secondaryAction={
                declarationMissing && partyEditUrl
                    ? {
                          label: 'Update declaration',
                          onClick: () =>
                              openPartyEdit(partyEditUrl, onRefreshPayee),
                      }
                    : undefined
            }
        >
            {declarationMissing && payToType === 'owner' ? (
                <ConfirmationNotice
                    tone="warning"
                    title="Declaration Not Submitted"
                    testId="confirmation-warnings"
                >
                    The selected Truck Owner has not submitted the TDS
                    declaration. Applicable TDS will be deducted as per the
                    configured TDS rules. You may still confirm this Payee.
                </ConfirmationNotice>
            ) : null}
            {payee ? null : (
                <ConfirmationNotice tone="info" testId="payee-profile-pending">
                    The Party Master profile is not available yet; only the
                    Payee name and Truck are shown.
                </ConfirmationNotice>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
                <ConfirmationSection
                    title="General"
                    icon={Building2}
                    tone="business"
                >
                    <ConfirmationInfoGrid items={general} />
                </ConfirmationSection>
                {hasValues(tax) ? (
                    <ConfirmationSection
                        title="Tax"
                        icon={ReceiptText}
                        tone="warning"
                    >
                        <ConfirmationInfoGrid items={tax} />
                    </ConfirmationSection>
                ) : null}
                {hasValues(bankItems) ? (
                    <ConfirmationSection title="Bank" icon={Landmark}>
                        <ConfirmationInfoGrid items={bankItems} />
                    </ConfirmationSection>
                ) : null}
                {bookBalance !== null ? (
                    <ConfirmationSection
                        title="Financial"
                        icon={Wallet}
                        tone="financial"
                    >
                        <ConfirmationInfoGrid
                            items={[
                                {
                                    label: 'Available Book Balance',
                                    value: (
                                        <span className="text-base">
                                            <FinancialValue
                                                value={bookBalance}
                                                role="bookBalance"
                                            />
                                        </span>
                                    ),
                                    span: 'full',
                                },
                            ]}
                        />
                    </ConfirmationSection>
                ) : null}
            </div>
        </ConfirmationDialog>
    );
}
