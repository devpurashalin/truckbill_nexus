import {
    CircleCheck,
    CircleX,
    TriangleAlert,
    type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type ConfirmationBadgeTone =
    | 'success'
    | 'warning'
    | 'danger'
    | 'info'
    | 'neutral';

const BADGE_TONE_CLASS: Record<ConfirmationBadgeTone, string> = {
    success:
        'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
    warning:
        'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200',
    danger: 'border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200',
    info: 'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-200',
    neutral: 'border-border bg-muted text-foreground',
};

/** Text-labelled status badge; colour is never the only signal. */
export function ConfirmationBadge({
    tone,
    icon: Icon,
    children,
    testId,
}: {
    tone: ConfirmationBadgeTone;
    icon?: LucideIcon;
    children: ReactNode;
    testId?: string;
}) {
    return (
        <span
            className={cn(
                'inline-flex w-fit items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap',
                BADGE_TONE_CLASS[tone],
            )}
            data-badge-tone={tone}
            data-testid={testId}
        >
            {Icon ? <Icon className="size-3.5" aria-hidden /> : null}
            {children}
        </span>
    );
}

/** Active PAN green, Inactive PAN red; nothing when the status is unknown. */
export function PanStatusBadge({
    status,
}: {
    status: 'active' | 'inactive' | null | undefined;
}) {
    if (!status) {
        return null;
    }

    return status === 'active' ? (
        <ConfirmationBadge
            tone="success"
            icon={CircleCheck}
            testId="pan-status"
        >
            PAN Active
        </ConfirmationBadge>
    ) : (
        <ConfirmationBadge tone="danger" icon={CircleX} testId="pan-status">
            PAN Inactive
        </ConfirmationBadge>
    );
}

/** TDS declaration status; Not Submitted is an amber warning, never a blocker. */
export function DeclarationBadge({
    received,
}: {
    received: boolean | null | undefined;
}) {
    if (received === null || received === undefined) {
        return null;
    }

    return received ? (
        <ConfirmationBadge
            tone="success"
            icon={CircleCheck}
            testId="declaration-status"
        >
            Declaration Submitted
        </ConfirmationBadge>
    ) : (
        <ConfirmationBadge
            tone="warning"
            icon={TriangleAlert}
            testId="declaration-status"
        >
            Declaration Not Submitted
        </ConfirmationBadge>
    );
}
