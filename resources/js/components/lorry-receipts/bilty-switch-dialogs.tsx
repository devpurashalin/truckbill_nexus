import { ArrowRight, Route, Truck } from 'lucide-react';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationNotice,
    ConfirmationSection,
} from '@/components/form-confirmation/confirmation-layout';
import type { VehicleSelectOption } from '@/components/searchable-vehicle-select';
import { TRIP_TYPE_LABEL, type TripType } from '@/lib/ownfleet-trip';

const KEPT_ON_SWITCH =
    'Receipt Details, Parties and Goods are kept exactly as entered.';

function ownershipLabel(ownership: string | null | undefined): string {
    if (ownership === 'own') {
        return 'Own Vehicle';
    }

    return ownership === 'market' ? 'Market Vehicle' : 'Vehicle';
}

function TruckCard({
    heading,
    truck,
}: {
    heading: string;
    truck: VehicleSelectOption | null;
}) {
    const isOwn = truck?.ownership === 'own';
    const person = isOwn ? truck?.primary_driver_name : truck?.owner_name;

    return (
        <div className="min-w-0 space-y-1.5 rounded-md border border-border bg-card p-3">
            <p className="text-xs text-muted-foreground">{heading}</p>
            <p className="font-mono text-lg font-bold tracking-wide break-all">
                {truck?.registration_number ?? '—'}
            </p>
            <ConfirmationBadge tone={isOwn ? 'success' : 'info'}>
                {ownershipLabel(truck?.ownership)}
            </ConfirmationBadge>
            {person ? (
                <p className="text-xs text-muted-foreground">
                    {isOwn ? 'Primary Driver' : 'Truck Owner'}:{' '}
                    <span className="font-medium text-foreground">
                        {person}
                    </span>
                </p>
            ) : null}
        </div>
    );
}

/** What the form clears when the Truck changes, by the outgoing and incoming ownership. */
function clearedOnTruckSwitch(
    current: VehicleSelectOption | null,
    next: VehicleSelectOption | null,
): string[] {
    const leavingOwnership = current?.ownership ?? null;
    const changesOwnership = leavingOwnership !== (next?.ownership ?? null);
    if (leavingOwnership === 'market') {
        return [
            'Pay To, Payee, Agency and the confirmed TDS details are cleared.',
            'A manually chosen Driver is cleared.',
            ...(changesOwnership
                ? ['Broker From / To locations are cleared.']
                : []),
        ];
    }

    return [
        'Driver, substitute driver and Trip Planning entries are cleared.',
        ...(changesOwnership
            ? ['Own Fleet From / To stations are cleared.']
            : []),
    ];
}

/** Bilty form: confirm replacing a Truck whose dependent entries would be lost (Rules §49). */
export function BiltySwitchTruckDialog({
    open,
    onOpenChange,
    current,
    next,
    onConfirm,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    current: VehicleSelectOption | null;
    next: VehicleSelectOption | null;
    onConfirm: () => void;
}) {
    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone="update"
            size="medium"
            title="Switch Truck?"
            description={`Replace ${current?.registration_number ?? 'the current truck'} with ${next?.registration_number ?? 'another truck'} on this Bilty.`}
            confirmLabel="Switch Truck"
            dismissLabel="Keep Current Truck"
            onConfirm={onConfirm}
        >
            <ConfirmationSection title="Truck" icon={Truck} tone="business">
                <div
                    className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2"
                    data-testid="switch-truck-comparison"
                >
                    <TruckCard heading="Current Truck" truck={current} />
                    <ArrowRight
                        className="size-4 text-muted-foreground"
                        aria-label="to"
                    />
                    <TruckCard heading="New Truck" truck={next} />
                </div>
            </ConfirmationSection>
            <ConfirmationNotice
                tone="warning"
                title="Entries from the current truck"
                items={clearedOnTruckSwitch(current, next)}
                testId="switch-truck-cleared"
            />
            <p className="text-sm text-muted-foreground">{KEPT_ON_SWITCH}</p>
        </ConfirmationDialog>
    );
}

/** OwnFleet Bilty form: confirm a Trip Type change that discards route, leg or allocation rows. */
export function BiltySwitchTripTypeDialog({
    open,
    onOpenChange,
    current,
    next,
    onConfirm,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    current: TripType;
    next: TripType | null;
    onConfirm: () => void;
}) {
    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone="update"
            size="compact"
            title="Switch Trip Type?"
            description="Route entries that do not fit the new Trip Type are discarded."
            confirmLabel="Switch Trip Type"
            dismissLabel="Keep Current Trip Type"
            onConfirm={onConfirm}
        >
            <ConfirmationSection title="Trip Type" icon={Route} tone="route">
                <div
                    className="flex flex-wrap items-center gap-2"
                    data-testid="switch-trip-type-comparison"
                >
                    <ConfirmationBadge tone="neutral">
                        {TRIP_TYPE_LABEL[current]}
                    </ConfirmationBadge>
                    <ArrowRight
                        className="size-4 text-muted-foreground"
                        aria-label="to"
                    />
                    <ConfirmationBadge tone="info">
                        {next ? TRIP_TYPE_LABEL[next] : '—'}
                    </ConfirmationBadge>
                </div>
            </ConfirmationSection>
            <ConfirmationNotice
                tone="warning"
                items={[
                    'Route stations, parties, goods, e-way bills, legs and pickup / drop allocations that do not fit the new Trip Type are cleared.',
                ]}
            />
            <p className="text-sm text-muted-foreground">
                Receipt Details, Truck, Driver and compatible Trip Planning are
                kept.
            </p>
        </ConfirmationDialog>
    );
}
