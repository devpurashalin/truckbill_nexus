import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import type { AccountingShortcutListing } from '@/components/accounting/accounting-shortcut-registry';

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    shortcuts: AccountingShortcutListing[];
};

export function AccountingShortcutHelpButton({
    onClick,
}: {
    onClick: () => void;
}) {
    return (
        <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClick}
            aria-keyshortcuts="?"
        >
            Keyboard shortcuts
        </Button>
    );
}

export function AccountingShortcutHelpDialog({
    open,
    onOpenChange,
    shortcuts,
}: Props) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Keyboard shortcuts</DialogTitle>
                    <DialogDescription>
                        F-keys and Ctrl or Command chords work while a field is
                        focused. The ? key does not, so it can be typed in
                        narration. Shortcuts pause while a dialog is open.
                        Escape closes that dialog and does not post the voucher.
                        Review opens confirmation; posting still requires
                        Confirm.
                    </DialogDescription>
                </DialogHeader>
                <div className="overflow-x-auto rounded-md border">
                    <table className="w-full text-left text-sm">
                        <caption className="sr-only">
                            Accounting keyboard shortcuts
                        </caption>
                        <thead className="border-b bg-muted/40 text-muted-foreground">
                            <tr>
                                <th
                                    scope="col"
                                    className="px-3 py-2 font-medium"
                                >
                                    Action
                                </th>
                                <th
                                    scope="col"
                                    className="px-3 py-2 font-medium"
                                >
                                    Shortcut
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {shortcuts.map((shortcut) => (
                                <tr
                                    key={shortcut.id}
                                    className="border-b last:border-0"
                                >
                                    <th
                                        scope="row"
                                        className="px-3 py-2 text-left font-medium"
                                    >
                                        {shortcut.label}
                                        <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                                            {shortcut.detail}
                                        </span>
                                    </th>
                                    <td className="px-3 py-2 align-top">
                                        <ShortcutKeys shortcut={shortcut} />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function ShortcutKeys({ shortcut }: { shortcut: AccountingShortcutListing }) {
    return (
        <span className="inline-flex flex-wrap items-center gap-1.5">
            <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-xs font-medium text-foreground">
                {shortcut.keys}
            </kbd>
            {shortcut.mac_keys ? (
                <>
                    <span className="text-xs text-muted-foreground">macOS</span>
                    <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-xs font-medium text-foreground">
                        {shortcut.mac_keys}
                    </kbd>
                </>
            ) : null}
        </span>
    );
}
