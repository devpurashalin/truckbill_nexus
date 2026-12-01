import { useHttp } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import type { FtlCustomer, FtlTotals } from '@/components/invoices/ftl/types';

export type TripInvoiceCharge = {
    charge_type: string;
    description: string;
    amount: string;
};

export type TripInvoicePreviewRequest = {
    lorry_receipt_ids: string[];
    charges: TripInvoiceCharge[];
};

export type TripInvoicePreviewBilty = {
    id: string;
    lr_number: string;
    lr_date: string | null;
    vehicle_number: string | null;
    from: string | null;
    to: string | null;
    charged_weight_kg: string;
    /** Null for No-Freight-View users. */
    freight: string | null;
};

export type TripInvoicePreview = {
    customer: FtlCustomer;
    bilties: TripInvoicePreviewBilty[];
    charges: { label: string; description: string; amount: string | null }[];
    totals: FtlTotals;
};

type Settled = {
    key: string;
    preview: TripInvoicePreview | null;
    error: string | null;
};

/**
 * Server-calculated trip invoice review (Rules §10): fetched while the confirmation is open, so
 * the browser never recomputes freight, GST or the invoice total.
 */
export function useTripInvoicePreview(
    url: string,
    request: TripInvoicePreviewRequest,
    enabled: boolean,
): {
    preview: TripInvoicePreview | null;
    loading: boolean;
    error: string | null;
} {
    const [settled, setSettled] = useState<Settled | null>(null);
    const { transform, post, cancel } = useHttp<
        Record<string, never>,
        TripInvoicePreview
    >({});
    const key = JSON.stringify(request);

    useEffect(() => {
        if (!enabled) {
            return undefined;
        }

        const failed = (message: string) =>
            setSettled({ key, preview: null, error: message });

        transform(() => request);
        void post(url, {
            onSuccess: (preview) => setSettled({ key, preview, error: null }),
            onError: (errors) => {
                const first = Object.values(errors)[0];
                failed(
                    typeof first === 'string'
                        ? first
                        : 'The selected Bilties could not be priced.',
                );
            },
            onHttpException: () => {
                failed('Unable to calculate the invoice amounts.');

                return false;
            },
            onNetworkError: () => {
                failed(
                    'Unable to reach the server to calculate the invoice amounts.',
                );

                return false;
            },
        });

        return () => cancel();
        // `key` captures the exact request payload.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, enabled, url]);

    const current = enabled && settled?.key === key ? settled : null;

    return {
        preview: current?.preview ?? null,
        loading: enabled && current === null,
        error: current?.error ?? null,
    };
}
