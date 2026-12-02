/**
 * Accounting keyboard shortcuts.
 * Display strings must match App\Domains\Accounting\AccountingShortcutCatalog.
 * Modifier chords accept Ctrl on Windows/Linux and Command (metaKey) on macOS.
 */

export type AccountingShortcutListing = {
    id: string;
    label: string;
    keys: string;
    mac_keys: string | null;
    voucher_type: string | null;
    detail: string;
};

export type AccountingShortcutScope = 'both' | 'voucher';

type ShortcutChord =
    | { kind: 'plain'; key: string }
    | { kind: 'shift-key'; key: string }
    | { kind: 'mod'; key: string; shift: boolean }
    | { kind: 'alt'; key: string };

export type AccountingShortcut = AccountingShortcutListing & {
    scope: AccountingShortcutScope;
    chord: ShortcutChord;
};

export const ACCOUNTING_SHORTCUTS: AccountingShortcut[] = [
    shortcut(
        'contra',
        'Contra',
        'F4',
        null,
        'contra',
        'both',
        { kind: 'plain', key: 'F4' },
        'Switch to Contra, or open a Contra voucher from Accounting.',
    ),
    shortcut(
        'payment',
        'Payment',
        'F5',
        null,
        'payment',
        'both',
        { kind: 'plain', key: 'F5' },
        'Switch to Payment, or open a Payment voucher from Accounting.',
    ),
    shortcut(
        'receipt',
        'Receipt',
        'F6',
        null,
        'receipt',
        'both',
        { kind: 'plain', key: 'F6' },
        'Switch to Receipt, or open a Receipt voucher from Accounting.',
    ),
    shortcut(
        'journal',
        'Journal',
        'F7',
        null,
        'journal',
        'both',
        { kind: 'plain', key: 'F7' },
        'Switch to Journal, or open a Journal voucher from Accounting.',
    ),
    shortcut(
        'sales',
        'Sales',
        'F8',
        null,
        'sales',
        'both',
        { kind: 'plain', key: 'F8' },
        'Switch to Sales, or open a Sales voucher from Accounting.',
    ),
    shortcut(
        'purchase',
        'Purchase',
        'F9',
        null,
        'purchase',
        'both',
        { kind: 'plain', key: 'F9' },
        'Switch to Purchase, or open a Purchase voucher from Accounting.',
    ),
    shortcut(
        'credit_note',
        'Credit Note',
        'Ctrl+Shift+C',
        '⌘⇧C',
        'credit_note',
        'both',
        { kind: 'mod', key: 'c', shift: true },
        'Switch to Credit Note, or open one from Accounting. Command+Shift+C on macOS.',
    ),
    shortcut(
        'debit_note',
        'Debit Note',
        'Ctrl+Shift+D',
        '⌘⇧D',
        'debit_note',
        'both',
        { kind: 'mod', key: 'd', shift: true },
        'Switch to Debit Note, or open one from Accounting. Command+Shift+D on macOS.',
    ),
    shortcut(
        'ledger_quick_add',
        'Ledger quick add',
        'Ctrl+Shift+L',
        '⌘⇧L',
        null,
        'voucher',
        { kind: 'mod', key: 'l', shift: true },
        'On a voucher, open Add Ledger for the current line. Command+Shift+L on macOS.',
    ),
    shortcut(
        'add_line',
        'Add line',
        'Alt+Enter',
        '⌥↩',
        null,
        'voucher',
        { kind: 'alt', key: 'Enter' },
        'On a voucher, add a line. Option+Enter on macOS.',
    ),
    shortcut(
        'remove_line',
        'Remove blank line',
        'Alt+Backspace',
        '⌥⌫',
        null,
        'voucher',
        { kind: 'alt', key: 'Backspace' },
        'On a voucher, remove the last line only when it is blank and at least two lines remain. Option+Backspace on macOS.',
    ),
    shortcut(
        'review',
        'Review voucher',
        'Ctrl+Enter',
        '⌘↩',
        null,
        'voucher',
        { kind: 'mod', key: 'Enter', shift: false },
        'Opens the posting confirmation. It does not post the voucher. Command+Enter on macOS.',
    ),
    shortcut(
        'close',
        'Close or go back',
        'Escape',
        null,
        null,
        'both',
        { kind: 'plain', key: 'Escape' },
        'Closes an open dialog. On a voucher, Escape leaves a field, then returns to the Day Book.',
    ),
    shortcut(
        'help',
        'Keyboard shortcuts',
        '?',
        null,
        null,
        'both',
        { kind: 'shift-key', key: '?' },
        'Opens this list. Ignored while typing in a field so a question mark can be entered.',
    ),
];

export function matchAccountingShortcut(
    event: KeyboardEvent,
): AccountingShortcut | null {
    if (event.repeat) {
        return null;
    }

    return (
        ACCOUNTING_SHORTCUTS.find((entry) =>
            chordMatches(event, entry.chord),
        ) ?? null
    );
}

export function isEditableShortcutTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) {
        return false;
    }

    if (target.isContentEditable) {
        return true;
    }

    const tag = target.tagName;

    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

/** True when a dialog or sheet is open. Escape is left for that layer to close. */
export function isBlockingOverlayOpen(): boolean {
    return (
        document.querySelector(
            '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]',
        ) !== null
    );
}

function chordMatches(event: KeyboardEvent, chord: ShortcutChord): boolean {
    if (chord.kind === 'plain') {
        return (
            event.key === chord.key &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.altKey &&
            !event.shiftKey
        );
    }

    if (chord.kind === 'shift-key') {
        return (
            event.key === chord.key &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.altKey
        );
    }

    if (chord.kind === 'alt') {
        return (
            event.key === chord.key &&
            event.altKey &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.shiftKey
        );
    }

    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;

    return (
        key === chord.key &&
        (event.ctrlKey || event.metaKey) &&
        event.shiftKey === chord.shift &&
        !event.altKey
    );
}

function shortcut(
    id: string,
    label: string,
    keys: string,
    macKeys: string | null,
    voucherType: string | null,
    scope: AccountingShortcutScope,
    chord: ShortcutChord,
    detail: string,
): AccountingShortcut {
    return {
        id,
        label,
        keys,
        mac_keys: macKeys,
        voucher_type: voucherType,
        detail,
        scope,
        chord,
    };
}
