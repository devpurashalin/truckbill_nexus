import { useEffect, useRef, useState } from 'react';
import { pendingInvoices } from '@/routes/branch/accounting/ledgers';

export type BrokerPendingInvoice = {
    id: string;
    invoice_number: string;
    invoice_date: string | null;
    balance_due: string;
};

export type BrokerPendingInvoiceLookup = {
    status: 'loading' | 'ready' | 'error';
    invoices: BrokerPendingInvoice[];
};

/**
 * Loads open Broker invoices for party ledgers.
 * OwnFleet trip invoices and Partload invoices are not allocated here;
 * this screen only calls branch.accounting.ledgers.pending-invoices.
 */
export function useBrokerPendingInvoices(
    ledgerIds: string[],
): Record<string, BrokerPendingInvoiceLookup> {
    const [lookups, setLookups] = useState<
        Record<string, BrokerPendingInvoiceLookup>
    >({});
    const started = useRef(new Set<string>());
    const mounted = useRef(true);
    const key = [...new Set(ledgerIds.filter(Boolean))].sort().join('|');

    useEffect(() => {
        mounted.current = true;

        return () => {
            mounted.current = false;
        };
    }, []);

    useEffect(() => {
        const ids = key === '' ? [] : key.split('|');

        for (const id of ids) {
            if (started.current.has(id)) {
                continue;
            }

            started.current.add(id);
            setLookups((current) => ({
                ...current,
                [id]: { status: 'loading', invoices: [] },
            }));

            void fetch(pendingInvoices.url(id), {
                headers: {
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
                credentials: 'same-origin',
            })
                .then(async (response) => {
                    if (!response.ok) {
                        throw new Error('Pending invoices lookup failed.');
                    }

                    return (await response.json()) as {
                        invoices?: BrokerPendingInvoice[];
                    };
                })
                .then((json) => {
                    if (!mounted.current) {
                        return;
                    }

                    setLookups((current) => ({
                        ...current,
                        [id]: {
                            status: 'ready',
                            invoices: json.invoices ?? [],
                        },
                    }));
                })
                .catch(() => {
                    if (!mounted.current) {
                        return;
                    }

                    setLookups((current) => ({
                        ...current,
                        [id]: { status: 'error', invoices: [] },
                    }));
                });
        }
    }, [key]);

    return lookups;
}
