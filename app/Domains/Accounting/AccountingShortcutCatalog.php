<?php

declare(strict_types=1);

namespace App\Domains\Accounting;

/**
 * Shortcut labels sent to Accounting screens.
 * Key matching lives in resources/js/components/accounting/accounting-shortcut-registry.ts.
 * Keep the id, keys, and mac_keys strings in both places.
 */
final class AccountingShortcutCatalog
{
    /**
     * @return list<array{
     *     id: string,
     *     label: string,
     *     keys: string,
     *     mac_keys: string|null,
     *     voucher_type: string|null,
     *     detail: string
     * }>
     */
    public static function definitions(): array
    {
        return [
            self::entry('contra', 'Contra', 'F4', null, 'contra', 'Switch to Contra, or open a Contra voucher from Accounting.'),
            self::entry('payment', 'Payment', 'F5', null, 'payment', 'Switch to Payment, or open a Payment voucher from Accounting.'),
            self::entry('receipt', 'Receipt', 'F6', null, 'receipt', 'Switch to Receipt, or open a Receipt voucher from Accounting.'),
            self::entry('journal', 'Journal', 'F7', null, 'journal', 'Switch to Journal, or open a Journal voucher from Accounting.'),
            self::entry('sales', 'Sales', 'F8', null, 'sales', 'Switch to Sales, or open a Sales voucher from Accounting.'),
            self::entry('purchase', 'Purchase', 'F9', null, 'purchase', 'Switch to Purchase, or open a Purchase voucher from Accounting.'),
            self::entry('credit_note', 'Credit Note', 'Ctrl+Shift+C', '⌘⇧C', 'credit_note', 'Switch to Credit Note, or open one from Accounting. Command+Shift+C on macOS.'),
            self::entry('debit_note', 'Debit Note', 'Ctrl+Shift+D', '⌘⇧D', 'debit_note', 'Switch to Debit Note, or open one from Accounting. Command+Shift+D on macOS.'),
            self::entry('ledger_quick_add', 'Ledger quick add', 'Ctrl+Shift+L', '⌘⇧L', null, 'On a voucher, open Add Ledger for the current line. Command+Shift+L on macOS.'),
            self::entry('add_line', 'Add line', 'Alt+Enter', '⌥↩', null, 'On a voucher, add a line. Option+Enter on macOS.'),
            self::entry('remove_line', 'Remove blank line', 'Alt+Backspace', '⌥⌫', null, 'On a voucher, remove the last line only when it is blank and at least two lines remain. Option+Backspace on macOS.'),
            self::entry('review', 'Review voucher', 'Ctrl+Enter', '⌘↩', null, 'Opens the posting confirmation. It does not post the voucher. Command+Enter on macOS.'),
            self::entry('close', 'Close or go back', 'Escape', null, null, 'Closes an open dialog. On a voucher, Escape leaves a field, then returns to the Day Book.'),
            self::entry('help', 'Keyboard shortcuts', '?', null, null, 'Opens this list. Ignored while typing in a field so a question mark can be entered.'),
        ];
    }

    /**
     * @return array{id: string, label: string, keys: string, mac_keys: string|null, voucher_type: string|null, detail: string}
     */
    private static function entry(
        string $id,
        string $label,
        string $keys,
        ?string $macKeys,
        ?string $voucherType,
        string $detail,
    ): array {
        return [
            'id' => $id,
            'label' => $label,
            'keys' => $keys,
            'mac_keys' => $macKeys,
            'voucher_type' => $voucherType,
            'detail' => $detail,
        ];
    }
}
