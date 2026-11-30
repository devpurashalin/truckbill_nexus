import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

/**
 * Compact single-line role badges for Party Master screens; wraps only below `lg`.
 */
export function PartyRoleBadges({
    labels,
    className,
}: {
    labels: string[];
    className?: string;
}) {
    return (
        <span
            className={cn(
                'flex min-w-0 flex-wrap items-center gap-1 lg:flex-nowrap',
                className,
            )}
            aria-label="Roles"
            data-testid="party-role-badges"
        >
            {labels.map((label) => (
                <Badge
                    key={label}
                    variant="secondary"
                    className="shrink-0 px-1.5 py-0 text-[0.7rem] leading-5 whitespace-nowrap"
                >
                    {label}
                </Badge>
            ))}
        </span>
    );
}
