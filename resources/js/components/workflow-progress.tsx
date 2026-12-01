import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export type WorkflowStep = {
    id: string;
    label: string;
    status: 'complete' | 'current' | 'upcoming' | 'blocked';
};

type WorkflowProgressProps = {
    steps: WorkflowStep[];
    compact?: boolean;
    className?: string;
    'aria-label'?: string;
};

/**
 * Horizontal workflow indicator for Trip / Enquiry / Invoice lifecycles.
 */
export function WorkflowProgress({
    steps,
    compact = false,
    className,
    'aria-label': ariaLabel = 'Workflow progress',
}: WorkflowProgressProps) {
    return (
        <ol
            aria-label={ariaLabel}
            className={cn(
                compact
                    ? cn(
                          'grid grid-cols-2 gap-1 rounded-xl border border-border bg-card p-1.5 shadow-xs sm:grid-cols-3',
                          steps.length <= 6
                              ? 'lg:grid-cols-6'
                              : 'lg:grid-cols-7',
                      )
                    : 'grid gap-2 rounded-xl border border-border bg-card p-3 shadow-xs sm:grid-cols-2 lg:grid-cols-4',
                className,
            )}
        >
            {steps.map((step, index) => {
                const isComplete = step.status === 'complete';
                const isCurrent = step.status === 'current';
                const isBlocked = step.status === 'blocked';

                return (
                    <li
                        key={step.id}
                        className={cn(
                            'flex items-center rounded-lg',
                            compact ? 'gap-2 px-2 py-1.5' : 'gap-3 px-3 py-2',
                            isCurrent
                                ? 'bg-[color-mix(in_srgb,var(--brand-blue)_12%,white)]'
                                : null,
                            isBlocked ? 'opacity-60' : null,
                        )}
                    >
                        <span
                            className={cn(
                                'flex shrink-0 items-center justify-center rounded-full font-semibold',
                                compact
                                    ? 'size-6 text-[11px]'
                                    : 'size-8 text-xs',
                                isComplete
                                    ? 'bg-[var(--brand-green)] text-white'
                                    : isCurrent
                                      ? 'bg-[var(--brand-blue)] text-white'
                                      : isBlocked
                                        ? 'bg-destructive/15 text-destructive'
                                        : 'bg-muted text-muted-foreground',
                            )}
                            aria-hidden
                        >
                            {isComplete ? (
                                <Check
                                    className={compact ? 'size-3.5' : 'size-4'}
                                />
                            ) : (
                                index + 1
                            )}
                        </span>
                        <div className="min-w-0">
                            <p
                                title={step.label}
                                className={cn(
                                    'truncate font-medium text-foreground',
                                    compact
                                        ? 'text-xs leading-tight'
                                        : 'text-sm',
                                )}
                            >
                                {step.label}
                            </p>
                            <p
                                className={cn(
                                    'text-muted-foreground capitalize',
                                    compact
                                        ? 'text-[10px] leading-tight'
                                        : 'text-xs',
                                )}
                            >
                                {step.status === 'upcoming'
                                    ? 'Upcoming'
                                    : step.status}
                            </p>
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}
