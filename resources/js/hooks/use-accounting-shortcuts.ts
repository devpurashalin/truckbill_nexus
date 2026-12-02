import { router } from '@inertiajs/react';
import { useEffect, useRef } from 'react';
import {
    isBlockingOverlayOpen,
    isEditableShortcutTarget,
    matchAccountingShortcut,
    type AccountingShortcut,
} from '@/components/accounting/accounting-shortcut-registry';
import { create as createVoucher } from '@/routes/branch/accounting/vouchers';

export type AccountingShortcutSurface = 'workspace' | 'voucher-create';

export type AccountingShortcutHandlers = {
    surface: AccountingShortcutSurface;
    /** Workspace navigation is skipped when the user cannot create vouchers. */
    canCreate?: boolean;
    onVoucherType?: (voucherType: string) => void;
    /** Opens the existing review confirmation. Must not post by itself. */
    onReview?: () => void;
    onBack?: () => void;
    onAddLine?: () => void;
    onRemoveLine?: () => void;
    onQuickAddLedger?: () => void;
    onHelp?: () => void;
};

/**
 * Listens for Accounting shortcuts on the current surface.
 * Confirmation dialogs and financial validation stay in the page handlers.
 */
export function useAccountingShortcuts(
    handlers: AccountingShortcutHandlers,
): void {
    const handlersRef = useRef(handlers);
    handlersRef.current = handlers;

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            const shortcut = matchAccountingShortcut(event);
            if (
                !shortcut ||
                !appliesToSurface(shortcut, handlersRef.current.surface)
            ) {
                return;
            }

            if (isBlockingOverlayOpen()) {
                return;
            }

            if (
                shortcut.id === 'help' &&
                isEditableShortcutTarget(event.target)
            ) {
                return;
            }

            if (!dispatchShortcut(event, shortcut, handlersRef.current)) {
                return;
            }

            event.preventDefault();
            event.stopPropagation();
        };

        window.addEventListener('keydown', onKeyDown, true);

        return () => window.removeEventListener('keydown', onKeyDown, true);
    }, []);
}

function appliesToSurface(
    shortcut: AccountingShortcut,
    surface: AccountingShortcutSurface,
): boolean {
    if (shortcut.scope === 'both') {
        return true;
    }

    return surface === 'voucher-create';
}

function dispatchShortcut(
    event: KeyboardEvent,
    shortcut: AccountingShortcut,
    handlers: AccountingShortcutHandlers,
): boolean {
    if (shortcut.id === 'close') {
        return dispatchClose(event, handlers);
    }

    if (shortcut.id === 'help') {
        handlers.onHelp?.();

        return true;
    }

    if (shortcut.voucher_type) {
        return dispatchVoucherType(shortcut.voucher_type, handlers);
    }

    if (handlers.surface !== 'voucher-create') {
        return false;
    }

    if (shortcut.id === 'review') {
        handlers.onReview?.();

        return true;
    }

    if (shortcut.id === 'add_line') {
        handlers.onAddLine?.();

        return true;
    }

    if (shortcut.id === 'remove_line') {
        handlers.onRemoveLine?.();

        return true;
    }

    if (shortcut.id === 'ledger_quick_add') {
        handlers.onQuickAddLedger?.();

        return true;
    }

    return false;
}

function dispatchClose(
    event: KeyboardEvent,
    handlers: AccountingShortcutHandlers,
): boolean {
    if (
        handlers.surface === 'voucher-create' &&
        isEditableShortcutTarget(event.target) &&
        event.target instanceof HTMLElement
    ) {
        event.target.blur();

        return true;
    }

    if (!handlers.onBack) {
        return false;
    }

    handlers.onBack();

    return true;
}

function dispatchVoucherType(
    voucherType: string,
    handlers: AccountingShortcutHandlers,
): boolean {
    if (handlers.surface === 'voucher-create') {
        handlers.onVoucherType?.(voucherType);

        return true;
    }

    if (!handlers.canCreate) {
        return false;
    }

    router.visit(
        createVoucher.url({
            query: { voucher_type: voucherType },
        }),
    );

    return true;
}
