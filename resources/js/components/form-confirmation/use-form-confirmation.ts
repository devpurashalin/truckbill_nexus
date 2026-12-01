import type { Errors } from '@inertiajs/core';
import { useRef, useState } from 'react';
import { errorMessages } from './use-confirmation-visit';

/**
 * Review step for an Inertia `<Form>` (Rules §49): the first submit opens the confirmation with the
 * entered values, Confirm re-submits the same form, server errors stay in the dialog and success
 * closes it. Spread `formProps` onto the `<Form>`.
 */
export function useFormConfirmation(
    formId: string,
    onReview?: (data: FormData) => void,
) {
    const submitAllowed = useRef(false);
    const [open, setOpen] = useState(false);
    const [errors, setErrors] = useState<string[]>([]);
    const formElement = (): HTMLFormElement | null =>
        document.getElementById(formId) as HTMLFormElement | null;

    return {
        open,
        setOpen,
        errors,
        confirm: (): void => {
            submitAllowed.current = true;
            setErrors([]);
            formElement()?.requestSubmit();
        },
        formProps: {
            id: formId,
            onBefore: (): boolean => {
                if (submitAllowed.current) {
                    submitAllowed.current = false;
                    return true;
                }
                const form = formElement();
                if (!form) {
                    return true;
                }
                onReview?.(new FormData(form));
                setErrors([]);
                setOpen(true);
                return false;
            },
            onSuccess: (): void => setOpen(false),
            onError: (formErrors: Errors): void =>
                setErrors(errorMessages(formErrors)),
        },
    };
}

/** Trimmed string value of a form field; empty for files or missing fields. */
export function formText(data: FormData, field: string): string {
    const value = data.get(field);
    return typeof value === 'string' ? value.trim() : '';
}
