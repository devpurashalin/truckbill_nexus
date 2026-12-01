import { CircleX, TriangleAlert } from 'lucide-react';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
import { formatDisplayDate } from '@/lib/dates';
import { licenceExpiryStatus } from '@/lib/driver-licence';

/** DL validity date with a red Expired / amber Expiring Soon badge (Design §3 driver confirmation). */
export function DriverLicenceExpiry({ expiry }: { expiry: string }) {
    const state = licenceExpiryStatus(expiry)?.state ?? null;

    return (
        <span className="inline-flex flex-wrap items-center gap-1.5">
            <span
                className={
                    state === 'expired'
                        ? 'font-semibold text-destructive'
                        : state === 'expiring_soon'
                          ? 'font-semibold text-amber-700 dark:text-amber-400'
                          : undefined
                }
            >
                {formatDisplayDate(expiry)}
            </span>
            {state === 'expired' ? (
                <ConfirmationBadge
                    tone="danger"
                    icon={CircleX}
                    testId="licence-expiry"
                >
                    Expired
                </ConfirmationBadge>
            ) : null}
            {state === 'expiring_soon' ? (
                <ConfirmationBadge
                    tone="warning"
                    icon={TriangleAlert}
                    testId="licence-expiry"
                >
                    Expiring Soon
                </ConfirmationBadge>
            ) : null}
        </span>
    );
}
