import { useEffect, useState } from 'react';
import { useFlashToast } from '@/hooks/use-flash-toast';
import { useAppearance } from '@/hooks/use-appearance';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

const OPEN_DIALOG_SELECTOR = '[role="dialog"][data-state="open"]';

/** True while any modal dialog or sheet is open; their footers hold the primary actions. */
function useDialogOpen(): boolean {
    const [open, setOpen] = useState(false);

    useEffect(() => {
        const update = () =>
            setOpen(document.querySelector(OPEN_DIALOG_SELECTOR) !== null);
        const observer = new MutationObserver(update);
        observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['data-state'],
        });
        update();

        return () => observer.disconnect();
    }, []);

    return open;
}

function Toaster({ ...props }: ToasterProps) {
    const { appearance } = useAppearance();
    const dialogOpen = useDialogOpen();

    useFlashToast();

    return (
        <Sonner
            theme={appearance}
            className="toaster group"
            // Bottom-right toasts would cover a dialog's Confirm / Back to Edit footer.
            position={dialogOpen ? 'top-center' : 'bottom-right'}
            style={
                {
                    '--normal-bg': 'var(--popover)',
                    '--normal-text': 'var(--popover-foreground)',
                    '--normal-border': 'var(--border)',
                } as React.CSSProperties
            }
            {...props}
        />
    );
}

export { Toaster };
