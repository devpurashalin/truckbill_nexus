import { CircleX, TriangleAlert } from 'lucide-react';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
import { formatDisplayDate } from '@/lib/dates';

/** Mirrors `App\Domains\Document\Enums\DocumentExpiryStatus::EXPIRING_SOON_DAYS`. */
const EXPIRING_SOON_DAYS = 30;

type LicenceExpiryState = 'valid' | 'expiring_soon' | 'expired';

function startOfLocalDay(date: Date): number {
    return new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate(),
    ).getTime();
}

function licenceExpiryState(expiry: string): LicenceExpiryState | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(expiry);
    if (!match) {
        return null;
    }
    const expiresOn = new Date(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3]),
    ).getTime();
    const today = startOfLocalDay(new Date());
    const soonLimit = startOfLocalDay(
        new Date(Date.now() + EXPIRING_SOON_DAYS * 24 * 60 * 60 * 1000),
    );

    if (expiresOn < today) {
        return 'expired';
    }

    return expiresOn <= soonLimit ? 'expiring_soon' : 'valid';
}

/** DL validity date with a red Expired / amber Expiring Soon badge (Design §3 driver confirmation). */
export function DriverLicenceExpiry({ expiry }: { expiry: string }) {
    const state = licenceExpiryState(expiry);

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
