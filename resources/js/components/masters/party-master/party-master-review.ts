import type {
    ChangeReview,
    FieldReview,
    FieldReviewSection,
    ReviewTone,
} from '@/components/form-confirmation/types';
import { derivePartyFieldModel } from '@/components/masters/party-master/party-role-field-model';
import {
    PARTY_BANK_FIELDS,
    type DriverAttrs,
    type PartyBasicValues,
    type TransporterAttrs,
} from '@/components/masters/party-master/party-master-types';
import { maskAccountNumber } from '@/lib/account-number-mask';
import { formatDisplayDate } from '@/lib/dates';
import { formatAmount } from '@/lib/display-format';
import { driverTypeLabel } from '@/lib/driver-type';
import { formatTdsPercent } from '@/components/masters/party-master/use-transporter-tds-preview';

export type PartyReviewInput = {
    selectedRoles: string[];
    roleLabel: (role: string) => string;
    basic: PartyBasicValues;
    state: string;
    city: string;
    pan: string;
    transporter: TransporterAttrs;
    driver: DriverAttrs;
    /**
     * Applicable TDS from the authoritative engine (shared live preview on create/edit; the stored
     * rate for the original values). `rate` is null when the engine has no answer.
     */
    tds?: { rate: string | null; loading: boolean };
    /** Masked stored account number shown when edit leaves the number blank. */
    maskedAccountNumber?: string | null;
};

const ROLES_SECTION = 'Selected Roles';
const APPLICABLE_TDS_LABEL = 'Applicable TDS Rate';
const TDS_LOADING_VALUE = 'Calculating…';

/** Business emphasis: amber TDS / missing declaration, red inactive PAN, green active PAN. */
function reviewEmphasis(
    label: string,
    value: string,
): { tone?: ReviewTone; bold?: boolean } {
    if (label === APPLICABLE_TDS_LABEL && value !== TDS_LOADING_VALUE) {
        return { tone: 'warning', bold: true };
    }
    if (label === 'Declaration Received' && value === 'No') {
        return { tone: 'warning' };
    }
    if (label === 'PAN Status') {
        if (value === 'Inactive') {
            return { tone: 'danger' };
        }
        if (value === 'Active') {
            return { tone: 'success' };
        }
    }

    return {};
}

function withEmphasis(field: FieldReview): FieldReview {
    const emphasis = reviewEmphasis(field.label, field.value);

    return emphasis.tone || emphasis.bold ? { ...field, ...emphasis } : field;
}

function applicableTdsValue(input: PartyReviewInput): string {
    if (input.tds?.loading) {
        return TDS_LOADING_VALUE;
    }

    return formatTdsPercent(input.tds?.rate);
}

function yesNo(value: string): string {
    return value === '1' ? 'Yes' : value === '0' ? 'No' : '';
}

export function maskAadhaar(value: string): string {
    const digits = value.replace(/\D/g, '');
    return digits.length >= 4 ? `XXXX XXXX ${digits.slice(-4)}` : '';
}

/** Formatted for display; blank stays blank so create review drops it and edit diffs see a cleared value. */
function displayDate(value: string): string {
    return value === '' ? '' : formatDisplayDate(value);
}

function displayAmount(value: string): string {
    return value.trim() === '' ? '' : formatAmount(value);
}

function titleCase(value: string): string {
    return value === '' ? '' : value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * Business-readable Party values grouped by section, limited to the selected roles.
 * Empty values are kept so edit diffs can show cleared fields.
 */
function partyReviewSections(input: PartyReviewInput): FieldReviewSection[] {
    const { basic, transporter, driver } = input;
    const model = derivePartyFieldModel(input.selectedRoles);
    const sections: FieldReviewSection[] = [
        {
            title: 'General Information',
            fields: [
                { label: 'Party Name', value: basic.name.trim() },
                {
                    label: 'Party Short Name',
                    value: basic.short_name.trim() || basic.name.trim(),
                },
            ],
        },
        {
            title: ROLES_SECTION,
            fields: [
                {
                    label: 'Roles',
                    value: input.selectedRoles.map(input.roleLabel).join(', '),
                },
            ],
        },
        {
            title: 'Contact Information',
            fields: [
                ...(model.showBusinessContact
                    ? [
                          {
                              label: 'Contact Person',
                              value: basic.contact_person.trim(),
                          },
                      ]
                    : []),
                {
                    label: model.driverOnly
                        ? 'Mobile Number'
                        : 'Contact Number',
                    value: basic.contact_number.trim(),
                },
                ...(model.showBusinessContact
                    ? [{ label: 'Email', value: basic.email.trim() }]
                    : []),
            ],
        },
        {
            title: 'Address',
            fields: [
                { label: 'State', value: input.state.trim() },
                { label: 'City', value: input.city.trim() },
                { label: 'Address', value: basic.address.trim() },
            ],
        },
    ];

    if (model.showGstBusinessTax || model.needsTransporter) {
        const pan = model.needsTransporter ? input.pan : basic.pan;
        sections.push({
            title: 'Business and Tax Information',
            fields: [
                ...(model.showPartyPanField || model.needsTransporter
                    ? [{ label: 'PAN', value: pan.trim().toUpperCase() }]
                    : []),
                ...(model.showGstBusinessTax
                    ? [
                          { label: 'GSTIN', value: basic.gstin.trim() },
                          {
                              label: 'GST Applicable',
                              value:
                                  yesNo(basic.is_gst_applicable) ||
                                  'Not specified',
                          },
                      ]
                    : []),
                ...(model.needsTransporter
                    ? [
                          {
                              label: 'PAN Status',
                              value: titleCase(transporter.pan_status),
                          },
                          {
                              label: 'Declaration Received',
                              value: yesNo(transporter.declaration),
                          },
                          {
                              label: 'Goods Vehicle Count',
                              value: transporter.goods_vehicles_count.trim(),
                          },
                          {
                              label: APPLICABLE_TDS_LABEL,
                              value: applicableTdsValue(input),
                          },
                          ...(transporter.tds_override
                              ? [
                                    {
                                        label: 'TDS Override %',
                                        value: formatTdsPercent(
                                            transporter.tds_percentage.trim(),
                                        ),
                                    },
                                    {
                                        label: 'TDS Adjustment Remark',
                                        value: transporter.tds_adjustment_remark.trim(),
                                    },
                                ]
                              : []),
                      ]
                    : []),
            ],
        });
    }

    if (model.needsDriver) {
        const permanent = driver.driver_type === 'permanent';
        sections.push({
            title: 'Driver Information',
            fields: [
                {
                    label: 'Driver Type',
                    value: driverTypeLabel(driver.driver_type),
                },
                {
                    label: 'Licence Number',
                    value: driver.license_number.trim(),
                },
                {
                    label: 'Licence Expiry',
                    value: displayDate(driver.license_expiry),
                },
                ...(permanent
                    ? [
                          {
                              label: 'Joining Date',
                              value: displayDate(driver.joining_date),
                          },
                          {
                              label: 'Aadhaar',
                              value: maskAadhaar(driver.aadhaar),
                          },
                          { label: 'Driver PAN', value: driver.pan.trim() },
                          {
                              label: 'Emergency Contact',
                              value: driver.emergency_contact_name.trim(),
                          },
                          {
                              label: 'Emergency Contact Mobile',
                              value: driver.emergency_contact_mobile.trim(),
                          },
                          {
                              label: 'Monthly Payment Base',
                              value: displayAmount(driver.monthly_payment_base),
                          },
                      ]
                    : []),
            ],
        });
    }

    if (model.showBankDetails) {
        sections.push({
            title: 'Bank Details',
            fields: PARTY_BANK_FIELDS.map(([key, label]) => ({
                label,
                value:
                    key === 'bank_account_number'
                        ? basic.bank_account_number.trim() !== ''
                            ? maskAccountNumber(basic.bank_account_number)
                            : (input.maskedAccountNumber ?? '')
                        : basic[key].trim(),
            })),
        });
    }

    return sections.map((section) => ({
        ...section,
        fields: section.fields?.map(withEmphasis),
    }));
}

/**
 * Edit confirmation: changed fields with previous and new values, plus added/removed roles.
 */
export function buildPartyEditReview(
    original: PartyReviewInput,
    next: PartyReviewInput,
): ChangeReview[] {
    const changes: ChangeReview[] = [];

    for (const role of next.selectedRoles) {
        if (!original.selectedRoles.includes(role)) {
            changes.push({
                group: ROLES_SECTION,
                label: next.roleLabel(role),
                previous: '—',
                next: 'Role added',
                changeType: 'added',
            });
        }
    }
    for (const role of original.selectedRoles) {
        if (!next.selectedRoles.includes(role)) {
            changes.push({
                group: ROLES_SECTION,
                label: original.roleLabel(role),
                previous: 'Role active',
                next: '—',
                changeType: 'removed',
            });
        }
    }

    const previousValues = new Map<string, string>();
    for (const section of partyReviewSections(original)) {
        for (const field of section.fields ?? []) {
            previousValues.set(`${section.title}|${field.label}`, field.value);
        }
    }

    for (const section of partyReviewSections(next)) {
        if (section.title === ROLES_SECTION) {
            continue;
        }
        for (const field of section.fields ?? []) {
            if (field.label === APPLICABLE_TDS_LABEL && field.value === '') {
                // No engine answer yet is not the same as a cleared rate.
                continue;
            }
            const previous =
                previousValues.get(`${section.title}|${field.label}`) ?? '';
            if (previous === field.value) {
                continue;
            }
            const emphasis = reviewEmphasis(field.label, field.value);
            changes.push({
                group: section.title,
                label: field.label,
                previous: previous || '—',
                next: field.value || '—',
                previousTone:
                    previous === ''
                        ? undefined
                        : reviewEmphasis(field.label, previous).tone,
                nextTone: emphasis.tone,
                bold: emphasis.bold,
                changeType:
                    previous === ''
                        ? 'added'
                        : field.value === ''
                          ? 'removed'
                          : 'modified',
            });
        }
    }

    return changes;
}
