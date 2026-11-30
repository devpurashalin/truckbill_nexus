import {
    ConfirmationBadge,
    type ConfirmationBadgeTone,
} from '@/components/form-confirmation/confirmation-badges';
import type { ConfirmationSummaryItem } from '@/components/form-confirmation/confirmation-financials';
import type { FinancialRole } from '@/components/form-confirmation/financial-role';

type FreightTermMeta = {
    label: string;
    badgeTone: ConfirmationBadgeTone;
    collectionLabel: string;
    collectionHint: string;
    collectionRole: FinancialRole;
};

const FREIGHT_TERMS: Record<string, FreightTermMeta> = {
    paid: {
        label: 'Paid',
        badgeTone: 'success',
        collectionLabel: 'Collected at Booking',
        collectionHint: 'Consignor pays at booking',
        collectionRole: 'payment',
    },
    to_pay: {
        label: 'To Pay',
        badgeTone: 'warning',
        collectionLabel: 'To Collect on Delivery',
        collectionHint: 'Consignee pays at delivery',
        collectionRole: 'outstanding',
    },
    tbb: {
        label: 'To Be Billed',
        badgeTone: 'info',
        collectionLabel: 'To Be Billed',
        collectionHint: 'Billed later on a Partload Invoice',
        collectionRole: 'outstanding',
    },
    foc: {
        label: 'FOC',
        badgeTone: 'neutral',
        collectionLabel: 'Free of Cost',
        collectionHint: 'No freight is collected',
        collectionRole: 'neutral',
    },
};

/** Display label for a Partload freight payment term (never the raw enum value). */
export function freightTermLabel(term: string | null | undefined): string {
    if (!term) {
        return '—';
    }

    return FREIGHT_TERMS[term]?.label ?? term;
}

/** Text-labelled To-Pay / Paid / TBB / FOC badge. */
export function FreightTermBadge({
    term,
}: {
    term: string | null | undefined;
}) {
    if (!term) {
        return null;
    }

    return (
        <ConfirmationBadge
            tone={FREIGHT_TERMS[term]?.badgeTone ?? 'neutral'}
            testId="freight-term-badge"
        >
            {freightTermLabel(term)}
        </ConfirmationBadge>
    );
}

/** Summary card describing how and when a Bilty's amount is collected. */
export function freightCollectionSummary(
    term: string,
    amount: number,
): ConfirmationSummaryItem {
    const meta = FREIGHT_TERMS[term];

    return {
        label: meta?.collectionLabel ?? 'Collection',
        value: meta?.collectionRole === 'neutral' ? 0 : amount,
        role: meta?.collectionRole ?? 'neutral',
        hint: meta?.collectionHint,
    };
}
