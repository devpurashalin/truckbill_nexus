import { useHttp } from '@inertiajs/react';
import { useEffect, useState } from 'react';

export type TripInvoiceChargeInput = {
    charge_type: string;
    description: string;
    amount: string;
};

export type TripInvoiceChargePreviewLine = {
    charge_type: string;
    label: string;
    description: string;
    /** Null for No-Freight-View users. */
    amount: string | null;
};

export type TripInvoiceChargeMoney = {
    additional_charges_total: string | null;
    taxable_total: string | null;
    gst_amount: string | null;
    cgst_amount: string | null;
    sgst_amount: string | null;
    igst_amount: string | null;
    invoice_total: string | null;
    gst_rate_percent: string | null;
    cgst_rate: string | null;
    sgst_rate: string | null;
    igst_rate: string | null;
    supply_type: 'intra_state' | 'inter_state' | null;
    tax_liability: string | null;
};

export type TripInvoiceChargePreview = {
    charges: TripInvoiceChargePreviewLine[];
    previous: TripInvoiceChargeMoney;
    revised: TripInvoiceChargeMoney;
};

type Settled = {
    key: string;
    preview: TripInvoiceChargePreview | null;
    error: string | null;
};

/**
 * Server-calculated additional-charge revision (Rules §10). The browser never recomputes GST.
 */
export function useTripInvoiceChargePreview(
    url: string,
    charges: TripInvoiceChargeInput[],
    enabled: boolean,
): {
    preview: TripInvoiceChargePreview | null;
    loading: boolean;
    error: string | null;
} {
    const [settled, setSettled] = useState<Settled | null>(null);
    const { transform, post, cancel } = useHttp<
        Record<string, never>,
        TripInvoiceChargePreview
    >({});
    const key = JSON.stringify(charges);

    useEffect(() => {
        if (!enabled) {
            return undefined;
        }

        const failed = (message: string) =>
            setSettled({ key, preview: null, error: message });

        transform(() => ({ charges }));
        void post(url, {
            onSuccess: (preview) => setSettled({ key, preview, error: null }),
            onError: (errors) => {
                const first = Object.values(errors)[0];
                failed(
                    typeof first === 'string'
                        ? first
                        : 'The additional charges could not be priced.',
                );
            },
            onHttpException: () => {
                failed('Unable to calculate the revised invoice amounts.');

                return false;
            },
            onNetworkError: () => {
                failed(
                    'Unable to reach the server to calculate the revised invoice amounts.',
                );

                return false;
            },
        });

        return () => cancel();
        // `key` captures the charge payload.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, enabled, url]);

    const current = enabled && settled?.key === key ? settled : null;

    return {
        preview: current?.preview ?? null,
        loading: enabled && current === null,
        error: current?.error ?? null,
    };
}
