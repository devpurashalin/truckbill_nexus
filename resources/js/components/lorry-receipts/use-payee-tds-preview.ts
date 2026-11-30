import { useCallback, useEffect, useState } from 'react';
import { formatPercent } from '@/lib/display-format';

export type PanStatusValue = 'active' | 'inactive';

/** Party Master profile of the Pay To party; bank and Book Balance are null when not authorized. */
export type PayeeProfile = {
    name: string;
    short_name: string | null;
    contact_person: string | null;
    contact_number: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    pan: string | null;
    pan_status: PanStatusValue | null;
    goods_vehicles_count: string | null;
    bank: {
        bank_name: string | null;
        account_holder_name: string | null;
        account_number: string | null;
        ifsc: string | null;
        bank_short_name: string | null;
        beneficiary_id: string | null;
    } | null;
    available_book_balance: string | null;
};

export type PayeeTdsPreview = {
    party_id: string;
    applicable_percent: string | null;
    declaration_received: boolean | null;
    party_edit_url: string | null;
    payee: PayeeProfile | null;
};

type PreviewPayload = Partial<Omit<PayeeTdsPreview, 'party_id'>>;

/** Loads the informational TDS preview and Party Master profile for the Pay To party. */
export function usePayeeTdsPreview(
    endpoint: string | null | undefined,
    partyId: string | null,
): {
    preview: PayeeTdsPreview | null;
    tdsLabel: string;
    refresh: () => void;
} {
    const [preview, setPreview] = useState<PayeeTdsPreview | null>(null);
    const [reloadToken, setReloadToken] = useState(0);

    useEffect(() => {
        if (!endpoint || !partyId) {
            setPreview(null);
            return;
        }
        const controller = new AbortController();
        const timer = window.setTimeout(() => {
            const query = new URLSearchParams({ party_id: partyId });
            void fetch(`${endpoint}?${query.toString()}`, {
                headers: {
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
                credentials: 'same-origin',
                signal: controller.signal,
            })
                .then(async (response) => {
                    if (!response.ok) {
                        throw new Error('TDS preview failed');
                    }
                    const payload = (await response.json()) as PreviewPayload;
                    setPreview({
                        party_id: partyId,
                        applicable_percent:
                            payload.applicable_percent?.trim() || null,
                        declaration_received:
                            payload.declaration_received ?? null,
                        party_edit_url: payload.party_edit_url ?? null,
                        payee: payload.payee ?? null,
                    });
                })
                .catch((error: unknown) => {
                    if (
                        !(error instanceof DOMException) ||
                        error.name !== 'AbortError'
                    ) {
                        setPreview(null);
                    }
                });
        }, 200);

        return () => {
            controller.abort();
            window.clearTimeout(timer);
        };
    }, [endpoint, partyId, reloadToken]);

    const refresh = useCallback(() => setReloadToken((token) => token + 1), []);
    const current = preview?.party_id === partyId ? preview : null;

    return {
        preview: current,
        tdsLabel: current?.applicable_percent
            ? formatPercent(current.applicable_percent)
            : '—',
        refresh,
    };
}
