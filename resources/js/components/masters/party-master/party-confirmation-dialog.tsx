import {
    Building2,
    IdCard,
    Landmark,
    MapPin,
    ReceiptText,
    UserRound,
} from 'lucide-react';
import { ChangeComparisonTable } from '@/components/form-confirmation/change-comparison-table';
import {
    ConfirmationBadge,
    DeclarationBadge,
    PanStatusBadge,
} from '@/components/form-confirmation/confirmation-badges';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import { FinancialValue } from '@/components/form-confirmation/confirmation-financials';
import {
    ConfirmationEditRemark,
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationNotice,
    ConfirmationSection,
    type ConfirmationInfoItem,
} from '@/components/form-confirmation/confirmation-layout';
import type { ChangeReview } from '@/components/form-confirmation/types';
import { DriverLicenceExpiry } from '@/components/masters/driver-licence-expiry';
import {
    maskAadhaar,
    type PartyReviewInput,
} from '@/components/masters/party-master/party-master-review';
import { derivePartyFieldModel } from '@/components/masters/party-master/party-role-field-model';
import { maskAccountNumber } from '@/lib/account-number-mask';
import { formatDisplayDate } from '@/lib/dates';
import { formatAmount } from '@/lib/display-format';
import { driverTypeLabel } from '@/lib/driver-type';

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Record noun for the title, e.g. "Party", "Driver", "Truck Owner". */
    subject: string;
    review: PartyReviewInput;
    /** Edit mode: changed fields and the mandatory audit remark. */
    edit?: { changes: ChangeReview[]; remark: string };
    description: string;
    /** Informational TDS engine warnings (never block saving). */
    warnings: string[];
    processing: boolean;
    errors: string[];
    onConfirm: () => void;
};

function hasValues(items: ConfirmationInfoItem[]): boolean {
    return items.some(
        (item) => item.value !== null && item.value !== undefined,
    );
}

/** Blank optional values are omitted from the create review. */
function optional(value: string): string | null {
    const trimmed = value.trim();

    return trimmed === '' ? null : trimmed;
}

function RoleBadges({ review }: { review: PartyReviewInput }) {
    return (
        <span className="flex flex-wrap gap-1.5" data-testid="party-roles">
            {review.selectedRoles.map((role) => (
                <ConfirmationBadge key={role} tone="info">
                    {review.roleLabel(role)}
                </ConfirmationBadge>
            ))}
        </span>
    );
}

function DriverTypeBadge({ type }: { type: string }) {
    return (
        <ConfirmationBadge
            tone={type === 'permanent' ? 'success' : 'neutral'}
            testId="driver-type"
        >
            {driverTypeLabel(type)}
        </ConfirmationBadge>
    );
}

/**
 * Party / Driver create (role-aware panels) and edit (changed fields + remark) confirmation
 * (Rules §49, Design §3). Shows only the panels the selected roles use, without repeating values.
 */
export function PartyConfirmationDialog({
    open,
    onOpenChange,
    subject,
    review,
    edit,
    description,
    warnings,
    processing,
    errors,
    onConfirm,
}: Props) {
    const model = derivePartyFieldModel(review.selectedRoles);
    const panelCount =
        2 +
        Number(model.showGstBusinessTax || model.needsTransporter) +
        Number(model.needsDriver) +
        Number(model.showBankDetails);

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone={edit ? 'update' : 'create'}
            size={edit || panelCount <= 2 ? 'medium' : 'large'}
            title={edit ? `Confirm ${subject} Update` : `Confirm ${subject}`}
            description={description}
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject={`The ${subject.toLowerCase()}`}
                        errors={errors}
                    />
                ) : undefined
            }
            onConfirm={onConfirm}
        >
            {edit ? (
                <PartyEditContent review={review} edit={edit} />
            ) : (
                <PartyCreateContent review={review} />
            )}
            {warnings.length > 0 ? (
                <ConfirmationNotice
                    tone="warning"
                    title="TDS warnings"
                    items={warnings}
                    testId="confirmation-warnings"
                />
            ) : null}
        </ConfirmationDialog>
    );
}

function PartyEditContent({
    review,
    edit,
}: {
    review: PartyReviewInput;
    edit: { changes: ChangeReview[]; remark: string };
}) {
    return (
        <>
            <ConfirmationSection title="Party" icon={Building2} tone="business">
                <ConfirmationInfoGrid
                    items={[
                        { label: 'Party Name', value: review.basic.name },
                        {
                            label: 'Roles',
                            value: <RoleBadges review={review} />,
                        },
                    ]}
                />
            </ConfirmationSection>
            {edit.changes.length > 0 ? (
                <ChangeComparisonTable changes={edit.changes} />
            ) : (
                <p className="text-sm text-muted-foreground">
                    No field changes detected.
                </p>
            )}
            <ConfirmationEditRemark remark={edit.remark} />
        </>
    );
}

function applicableTdsValue(review: PartyReviewInput) {
    const rate = review.tds?.rate ?? null;
    if (review.tds?.loading) {
        return 'Calculating…';
    }

    return rate !== null && rate !== '' ? (
        <FinancialValue value={rate} role="tds" format="percent" />
    ) : (
        'Not determined'
    );
}

function taxItems(review: PartyReviewInput): ConfirmationInfoItem[] {
    const { basic, transporter } = review;
    const model = derivePartyFieldModel(review.selectedRoles);
    const payee = model.needsTransporter;
    const pan = payee ? review.pan : basic.pan;

    return [
        {
            label: 'PAN',
            value:
                model.showPartyPanField || payee
                    ? optional(pan.toUpperCase())
                    : null,
        },
        {
            label: 'PAN Status',
            value:
                payee && transporter.pan_status ? (
                    <PanStatusBadge status={transporter.pan_status} />
                ) : null,
        },
        {
            label: 'GSTIN',
            value: model.showGstBusinessTax
                ? optional(basic.gstin.toUpperCase())
                : null,
        },
        {
            label: 'GST Applicable',
            value:
                model.showGstBusinessTax && basic.is_gst_applicable !== ''
                    ? basic.is_gst_applicable === '1'
                        ? 'Yes'
                        : 'No'
                    : null,
        },
        {
            label: 'TDS Declaration',
            value:
                payee && transporter.declaration !== '' ? (
                    <DeclarationBadge
                        received={transporter.declaration === '1'}
                    />
                ) : null,
        },
        {
            label: 'Goods Vehicle Count',
            value: payee ? optional(transporter.goods_vehicles_count) : null,
        },
        {
            label: 'Applicable TDS Rate',
            value: payee ? applicableTdsValue(review) : null,
        },
        {
            label: 'TDS Override',
            value:
                payee && transporter.tds_override ? (
                    <FinancialValue
                        value={transporter.tds_percentage}
                        role="tds"
                        format="percent"
                    />
                ) : null,
        },
        {
            label: 'TDS Adjustment Remark',
            value:
                payee && transporter.tds_override
                    ? optional(transporter.tds_adjustment_remark)
                    : null,
            span: 'full',
        },
    ];
}

function driverItems(review: PartyReviewInput): ConfirmationInfoItem[] {
    const { driver } = review;
    const items: ConfirmationInfoItem[] = [
        { label: 'Licence Number', value: optional(driver.license_number) },
        {
            label: 'DL Valid Until',
            value: driver.license_expiry ? (
                <DriverLicenceExpiry expiry={driver.license_expiry} />
            ) : null,
        },
    ];
    if (driver.driver_type !== 'permanent') {
        return items;
    }

    return [
        ...items,
        {
            label: 'Joining Date',
            value: driver.joining_date
                ? formatDisplayDate(driver.joining_date)
                : null,
        },
        { label: 'Aadhaar', value: optional(maskAadhaar(driver.aadhaar)) },
        { label: 'Driver PAN', value: optional(driver.pan.toUpperCase()) },
        {
            label: 'Monthly Payment Base',
            value: optional(driver.monthly_payment_base)
                ? formatAmount(driver.monthly_payment_base)
                : null,
        },
        {
            label: 'Emergency Contact',
            value: optional(
                [
                    driver.emergency_contact_name.trim(),
                    driver.emergency_contact_mobile.trim(),
                ]
                    .filter(Boolean)
                    .join(' · '),
            ),
            span: 'full',
        },
    ];
}

function bankItems(review: PartyReviewInput): ConfirmationInfoItem[] {
    const { basic } = review;

    return [
        { label: 'Bank Name', value: optional(basic.bank_name) },
        {
            label: 'Account Holder',
            value: optional(basic.bank_account_holder_name),
        },
        {
            label: 'Account Number',
            value: optional(basic.bank_account_number)
                ? maskAccountNumber(basic.bank_account_number)
                : (review.maskedAccountNumber ?? null),
        },
        { label: 'IFSC', value: optional(basic.bank_ifsc.toUpperCase()) },
        { label: 'Bank Short Name', value: optional(basic.bank_short_name) },
        { label: 'Beneficiary ID', value: optional(basic.bank_beneficiary_id) },
    ];
}

function PartyCreateContent({ review }: { review: PartyReviewInput }) {
    const { basic, driver } = review;
    const model = derivePartyFieldModel(review.selectedRoles);
    const shortName = optional(basic.short_name);
    const tax =
        model.showGstBusinessTax || model.needsTransporter
            ? taxItems(review)
            : [];
    const bank = model.showBankDetails ? bankItems(review) : [];

    return (
        <div className="grid gap-3 lg:grid-cols-2">
            <ConfirmationSection
                title="General Information"
                icon={model.driverOnly ? UserRound : Building2}
                tone="business"
                aside={
                    model.needsDriver ? (
                        <DriverTypeBadge type={driver.driver_type} />
                    ) : null
                }
            >
                <ConfirmationInfoGrid
                    items={[
                        {
                            label: model.driverOnly
                                ? 'Driver Name'
                                : 'Party Name',
                            value: basic.name.trim(),
                            span: 'full',
                        },
                        {
                            label: 'Short Name',
                            value:
                                shortName && shortName !== basic.name.trim()
                                    ? shortName
                                    : null,
                            span: 'full',
                        },
                        {
                            label: 'Roles',
                            value: <RoleBadges review={review} />,
                            span: 'full',
                        },
                    ]}
                />
            </ConfirmationSection>

            <ConfirmationSection title="Contact & Address" icon={MapPin}>
                <ConfirmationInfoGrid
                    items={[
                        {
                            label: 'Contact Person',
                            value: model.showBusinessContact
                                ? optional(basic.contact_person)
                                : null,
                        },
                        {
                            label: model.driverOnly
                                ? 'Mobile Number'
                                : 'Contact Number',
                            value: optional(basic.contact_number),
                        },
                        {
                            label: 'Email',
                            value: model.showBusinessContact
                                ? optional(basic.email)
                                : null,
                        },
                        { label: 'State', value: optional(review.state) },
                        { label: 'City', value: optional(review.city) },
                        {
                            label: 'Address',
                            value: optional(basic.address),
                            span: 'full',
                        },
                    ]}
                />
            </ConfirmationSection>

            {hasValues(tax) ? (
                <ConfirmationSection
                    title="Tax & Compliance"
                    icon={ReceiptText}
                    tone="financial"
                >
                    <ConfirmationInfoGrid items={tax} />
                </ConfirmationSection>
            ) : null}

            {model.needsDriver ? (
                <ConfirmationSection
                    title="Driver Licence & Identity"
                    icon={IdCard}
                >
                    <ConfirmationInfoGrid items={driverItems(review)} />
                </ConfirmationSection>
            ) : null}

            {hasValues(bank) ? (
                <ConfirmationSection title="Bank Details" icon={Landmark}>
                    <ConfirmationInfoGrid items={bank} />
                </ConfirmationSection>
            ) : null}
        </div>
    );
}
