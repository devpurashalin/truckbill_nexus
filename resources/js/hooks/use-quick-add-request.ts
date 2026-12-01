import { useState } from 'react';
import { getCsrfToken } from '@/lib/csrf';

type ErrorBag = Record<string, string[] | string>;

export type QuickAddFailure = {
    /** Shown at the top of the sheet after returning from the confirmation. */
    message: string;
    /** Every server message, listed inside the confirmation. */
    messages: string[];
};

function firstMessages(errors: ErrorBag | undefined): Record<string, string> {
    return Object.fromEntries(
        Object.entries(errors ?? {}).map(([key, value]) => [
            key,
            Array.isArray(value) ? (value[0] ?? '') : value,
        ]),
    );
}

/**
 * JSON create request behind a Quick Add confirmation (Rules §49 / §50): the confirmation stays
 * open while processing and on failure, listing the server errors, and field errors map back
 * to the sheet's fields for Back to Edit.
 */
export function useQuickAddRequest(subject: string) {
    const [processing, setProcessing] = useState(false);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [failure, setFailure] = useState<QuickAddFailure | null>(null);

    const fail = (message: string): void => {
        setFailure({ message, messages: [message] });
    };

    const create = async <T>(
        url: string,
        payload: unknown,
        parse: (json: unknown) => T | null,
    ): Promise<T | null> => {
        setProcessing(true);
        setFieldErrors({});
        setFailure(null);

        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-CSRF-TOKEN': getCsrfToken(),
                    'X-XSRF-TOKEN': getCsrfToken(),
                },
                credentials: 'same-origin',
                body: JSON.stringify(payload),
            });
            const json: unknown = await response.json().catch(() => null);

            if (!response.ok) {
                const body = (json ?? {}) as {
                    message?: string;
                    errors?: ErrorBag;
                };
                const errors = firstMessages(body.errors);
                const messages = [
                    ...new Set(Object.values(errors).filter(Boolean)),
                ];
                // Field messages already show under their fields; the sheet only needs a pointer.
                const message =
                    messages.length > 0
                        ? 'Please correct the highlighted fields.'
                        : (body.message ?? `Unable to create the ${subject}.`);
                setFieldErrors(errors);
                setFailure({
                    message,
                    messages: messages.length > 0 ? messages : [message],
                });

                return null;
            }

            const created = parse(json);
            if (created === null) {
                fail(
                    `The ${subject} was created but the response was incomplete. Refresh before trying again.`,
                );
            }

            return created;
        } catch {
            fail(`Network error while creating the ${subject}.`);

            return null;
        } finally {
            setProcessing(false);
        }
    };

    const reset = (): void => {
        setFieldErrors({});
        setFailure(null);
        setProcessing(false);
    };

    return { processing, fieldErrors, failure, create, reset };
}
