import { AlertTriangle, Lock, RotateCcw, Route } from 'lucide-react';
import InputError from '@/components/input-error';
import {
    SearchablePartySelect,
    type PartyOption,
} from '@/components/searchable-party-select';
import type { VehicleSelectOption } from '@/components/searchable-vehicle-select';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
    TRIP_TYPE_OPTIONS,
    driverLicenseWarning,
    type TripType,
} from '@/lib/ownfleet-trip';
import { cn } from '@/lib/utils';

type DriverFieldProps = {
    selectedVehicle: VehicleSelectOption | null | undefined;
    driverOptions: PartyOption[];
    driverPartyId: string;
    driverParty: PartyOption | null;
    onDriverChange: (nextId: string, party: PartyOption | null) => void;
    tripStartDate?: string | null;
    partiesOptionsUrl?: string | null;
    partiesStoreUrl?: string | null;
    errors: Record<string, string | undefined>;
};

export function OwnFleetDriverField({
    selectedVehicle,
    driverOptions,
    driverPartyId,
    driverParty,
    onDriverChange,
    tripStartDate = null,
    partiesOptionsUrl,
    partiesStoreUrl,
    errors,
}: DriverFieldProps) {
    const primaryDriverId = selectedVehicle?.primary_driver_party_id ?? '';
    const primaryDriverName = selectedVehicle?.primary_driver_name ?? '';
    const isUsingPrimary =
        Boolean(primaryDriverId) && driverPartyId === primaryDriverId;
    const isSubstitute =
        Boolean(primaryDriverId) &&
        driverPartyId !== '' &&
        driverPartyId !== primaryDriverId;

    const effectiveLicenseExpiry =
        driverParty?.license_expiry ??
        (isUsingPrimary
            ? selectedVehicle?.primary_driver_license_expiry
            : null);
    const licenseAlert = driverLicenseWarning(
        effectiveLicenseExpiry,
        tripStartDate,
    );

    const resetToPrimary = () => {
        if (!primaryDriverId) {
            return;
        }
        const found =
            driverOptions.find((d) => d.id === primaryDriverId) ?? null;
        onDriverChange(
            primaryDriverId,
            found ?? {
                id: primaryDriverId,
                name: primaryDriverName || 'Primary Driver',
                driver_type: selectedVehicle?.primary_driver_type ?? null,
                license_expiry:
                    selectedVehicle?.primary_driver_license_expiry ?? null,
            },
        );
    };

    return (
        <div className="space-y-1">
            <SearchablePartySelect
                id="driver_party_id"
                name="driver_party_id"
                label="Driver"
                options={driverOptions}
                searchUrl={partiesOptionsUrl}
                role="driver"
                createStoreUrl={partiesStoreUrl}
                createLabel="Add"
                createRole="driver"
                driverModule="ownfleet"
                value={driverPartyId}
                onValueChange={(nextId) => {
                    const found =
                        driverOptions.find((d) => d.id === nextId) ?? null;
                    onDriverChange(nextId, found);
                }}
                onPartyChange={(party) => {
                    if (party) {
                        onDriverChange(party.id, party);
                    }
                }}
                required
                emptyMessage="No eligible drivers in this branch."
                error={
                    errors.driver_party_id ?? errors.substitute_driver_party_id
                }
            />

            {isUsingPrimary || isSubstitute ? (
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                    {isUsingPrimary ? (
                        <Badge
                            variant="secondary"
                            className="h-4.5 border-emerald-200 bg-emerald-50 px-1.5 text-[10px] text-emerald-800"
                            data-testid="driver-primary-badge"
                        >
                            Primary Driver
                        </Badge>
                    ) : null}
                    {isSubstitute ? (
                        <Badge
                            variant="secondary"
                            className="h-4.5 border-amber-200 bg-amber-50 px-1.5 text-[10px] text-amber-900"
                            data-testid="driver-substitute-badge"
                        >
                            Substitute for this Trip
                        </Badge>
                    ) : null}
                    {isSubstitute && primaryDriverName ? (
                        <button
                            type="button"
                            onClick={resetToPrimary}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2A6FDB] hover:underline"
                        >
                            <RotateCcw className="size-2.5" aria-hidden />
                            Reset to {primaryDriverName}
                        </button>
                    ) : null}
                </div>
            ) : null}

            {/* Sync substitute driver hidden fields for TripService without extra picker clutter */}
            <input
                type="hidden"
                name="use_substitute_driver"
                value={isSubstitute ? '1' : '0'}
            />
            {isSubstitute ? (
                <input
                    type="hidden"
                    name="substitute_driver_party_id"
                    value={driverPartyId}
                />
            ) : null}

            {licenseAlert ? (
                <div
                    role="status"
                    data-testid="driver-license-warning"
                    className={cn(
                        'flex items-center gap-1.5 rounded border px-2 py-1 text-[11px]',
                        licenseAlert.level === 'expired'
                            ? 'border-red-300 bg-red-50 text-red-900'
                            : 'border-amber-300 bg-amber-50 text-amber-950',
                    )}
                >
                    <AlertTriangle className="size-3 shrink-0" aria-hidden />
                    <span>{licenseAlert.message}</span>
                </div>
            ) : null}
        </div>
    );
}

type TripTypeBarProps = {
    tripType: TripType;
    onRequestTripTypeChange: (nextType: TripType) => void;
    tripLockedReason?: string | null;
    errors: Record<string, string | undefined>;
};

export function OwnFleetTripTypeBar({
    tripType,
    onRequestTripTypeChange,
    tripLockedReason = null,
    errors,
}: TripTypeBarProps) {
    const activeOption =
        TRIP_TYPE_OPTIONS.find((opt) => opt.value === tripType) ??
        TRIP_TYPE_OPTIONS[0];

    return (
        <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <Label
                    required
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                >
                    <Route className="size-3 text-[#0d6efd]" aria-hidden />
                    Trip Type
                </Label>
                <span className="text-[11px] text-muted-foreground">
                    {activeOption.subtitle}
                </span>
            </div>

            <input type="hidden" name="trip_type" value={tripType} />

            <div
                role="radiogroup"
                aria-label="Trip Type"
                data-testid="trip-type-segmented"
                className="grid grid-cols-1 gap-1 rounded-md border border-slate-200 bg-white p-0.5 min-[400px]:grid-cols-3"
            >
                {TRIP_TYPE_OPTIONS.map((opt) => {
                    const active = tripType === opt.value;
                    const disabled = Boolean(tripLockedReason) && !active;
                    return (
                        <button
                            key={opt.value}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            disabled={disabled}
                            data-testid={`trip-type-${opt.value}`}
                            onClick={() => {
                                if (!active && !disabled) {
                                    onRequestTripTypeChange(opt.value);
                                }
                            }}
                            className={cn(
                                'flex h-7 items-center justify-center rounded px-2 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-[#0d6efd] focus-visible:outline-none',
                                active
                                    ? 'bg-[#0d6efd] text-white shadow-xs'
                                    : 'text-slate-700 hover:bg-slate-100',
                                disabled &&
                                    'cursor-not-allowed opacity-45 hover:bg-transparent',
                            )}
                        >
                            {opt.label}
                        </button>
                    );
                })}
            </div>

            {tripLockedReason ? (
                <p
                    className="flex items-center gap-1.5 text-[11px] text-amber-800"
                    data-testid="trip-type-lock-notice"
                >
                    <Lock className="size-3 shrink-0" aria-hidden />
                    <span>Trip Type locked: {tripLockedReason}</span>
                </p>
            ) : null}

            <InputError message={errors.trip_type} />
        </div>
    );
}
