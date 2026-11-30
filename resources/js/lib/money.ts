import { formatAmount } from '@/lib/display-format';

/** Display a server-computed decimal string as Indian Rupees (presentation only); blank counts as zero. */
export function formatInr(value: string | number | null | undefined): string {
    return formatAmount(value ?? 0);
}
