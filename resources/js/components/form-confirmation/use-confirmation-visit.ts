import { router } from '@inertiajs/react';
import type { Errors, RequestPayload } from '@inertiajs/core';
import { useState } from 'react';

type VisitMethod = 'post' | 'put' | 'patch' | 'delete';

type SubmitOptions = {
    /** Runs after a successful visit, typically closing the dialog. */
    onSuccess?: () => void;
    forceFormData?: boolean;
};

/** Validation messages flattened for `ConfirmationErrorSummary`, optionally excluding fields shown inline. */
export function errorMessages(
    errors: Errors,
    exclude: string[] = [],
): string[] {
    return [
        ...new Set(
            Object.entries(errors)
                .filter(
                    ([field, message]) => !exclude.includes(field) && message,
                )
                .map(([, message]) => message),
        ),
    ];
}

/**
 * Router submission for a confirmation dialog (Rules §49): tracks processing, keeps server
 * errors for the dialog's error slot and leaves closing to `onSuccess`.
 */
export function useConfirmationVisit() {
    const [processing, setProcessing] = useState(false);
    const [errors, setErrors] = useState<Errors>({});

    const submit = (
        method: VisitMethod,
        url: string,
        data: RequestPayload = {},
        options: SubmitOptions = {},
    ): void => {
        router.visit(url, {
            method,
            data,
            preserveScroll: true,
            // Without this, a validation redirect remounts the page and unmounts the open dialog.
            preserveState: 'errors',
            forceFormData: options.forceFormData,
            onStart: () => {
                setProcessing(true);
                setErrors({});
            },
            onSuccess: () => options.onSuccess?.(),
            onError: (visitErrors) => setErrors(visitErrors),
            onFinish: () => setProcessing(false),
        });
    };

    return {
        processing,
        errors,
        submit,
        clearErrors: () => setErrors({}),
    };
}
