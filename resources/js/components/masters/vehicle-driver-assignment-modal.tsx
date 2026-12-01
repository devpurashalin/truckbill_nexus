import { useEffect, useState } from 'react';
import { CalendarDays, Truck, UserRound } from 'lucide-react';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationNotice,
    ConfirmationSection,
    ConfirmationStatusChange,
} from '@/components/form-confirmation/confirmation-layout';
import {
    errorMessages,
    useConfirmationVisit,
} from '@/components/form-confirmation/use-confirmation-visit';
import InputError from '@/components/input-error';
import { DriverLicenceExpiry } from '@/components/masters/driver-licence-expiry';
import {
    SearchableCombobox,
    type ComboboxOption,
} from '@/components/searchable-combobox';
import {
    SearchablePartySelect,
    type PartyOption,
} from '@/components/searchable-party-select';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDisplayDate } from '@/lib/dates';

export type DriverAssignmentVehicleOption = {
    id: string;
    registration_number: string;
    primary_driver_party_id?: string | null;
};

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    assignBaseUrl?: string;
    fixedVehicle?: {
        id: string;
        registration_number: string;
        current_driver_name?: string | null;
    } | null;
    vehicleOptions?: DriverAssignmentVehicleOption[];
    driverOptions: PartyOption[];
    partiesOptionsUrl?: string;
    partiesStoreUrl?: string;
    canCreateParty?: boolean;
    defaultDate: string;
    mode?: 'assign' | 'change';
};

export function VehicleDriverAssignmentModal({
    open,
    onOpenChange,
    assignBaseUrl = '/vehicle-drivers',
    fixedVehicle = null,
    vehicleOptions = [],
    driverOptions,
    partiesOptionsUrl,
    partiesStoreUrl,
    canCreateParty = false,
    defaultDate,
    mode = 'assign',
}: Props) {
    const [vehicleId, setVehicleId] = useState(
        fixedVehicle?.id ?? vehicleOptions[0]?.id ?? '',
    );
    const [driverPartyId, setDriverPartyId] = useState('');
    const [driverParty, setDriverParty] = useState<PartyOption | null>(null);
    const [assignedFrom, setAssignedFrom] = useState(defaultDate);
    const [assignedTo, setAssignedTo] = useState('');
    const [remarks, setRemarks] = useState('');
    const [clientErrors, setClientErrors] = useState<Record<string, string>>(
        {},
    );
    const [reviewOpen, setReviewOpen] = useState(false);
    const visit = useConfirmationVisit();
    const errors = { ...visit.errors, ...clientErrors };

    useEffect(() => {
        if (open) {
            setVehicleId(fixedVehicle?.id ?? vehicleOptions[0]?.id ?? '');
            setDriverPartyId('');
            setDriverParty(null);
            setAssignedFrom(defaultDate);
            setAssignedTo('');
            setRemarks('');
            setClientErrors({});
            setReviewOpen(false);
            visit.clearErrors();
        }
        // `visit` is recreated every render; reset only when the modal opens.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, fixedVehicle?.id, vehicleOptions, defaultDate]);

    const vehicleComboboxOptions: ComboboxOption[] = vehicleOptions.map(
        (v) => ({
            id: v.id,
            label: v.registration_number,
        }),
    );
    const targetVehicleId = fixedVehicle?.id ?? vehicleId;
    const selectedVehicle = vehicleOptions.find(
        (vehicle) => vehicle.id === targetVehicleId,
    );
    const registrationNumber =
        fixedVehicle?.registration_number ??
        selectedVehicle?.registration_number ??
        '—';
    const currentDriverName =
        fixedVehicle?.current_driver_name ??
        driverOptions.find(
            (driver) => driver.id === selectedVehicle?.primary_driver_party_id,
        )?.name ??
        null;
    const newDriver =
        driverParty ??
        driverOptions.find((driver) => driver.id === driverPartyId) ??
        null;

    const openReview = (event: React.FormEvent) => {
        event.preventDefault();
        visit.clearErrors();
        if (!targetVehicleId) {
            setClientErrors({ vehicle_id: 'Select an Own Vehicle.' });
            return;
        }
        if (!driverPartyId) {
            setClientErrors({ driver_party_id: 'Select a Driver.' });
            return;
        }
        setClientErrors({});
        setReviewOpen(true);
    };

    const confirm = () => {
        visit.submit(
            'post',
            `${assignBaseUrl}/${targetVehicleId}/assign`,
            {
                driver_party_id: driverPartyId,
                assigned_from: assignedFrom,
                assigned_to: assignedTo || null,
                remarks: remarks || null,
            },
            {
                onSuccess: () => {
                    setReviewOpen(false);
                    onOpenChange(false);
                },
            },
        );
    };

    const title =
        mode === 'change' ? 'Change Primary Driver' : 'Assign Primary Driver';

    return (
        <>
            <Dialog open={open} onOpenChange={onOpenChange}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>{title}</DialogTitle>
                        <DialogDescription>
                            {fixedVehicle
                                ? `Assign or replace the Primary Driver for ${fixedVehicle.registration_number}. Prior assignment history and recorded Trips are preserved.`
                                : 'Select an eligible Own Vehicle and Driver-role Party. Any active primary driver on this vehicle will be closed one day before the new effective date.'}
                        </DialogDescription>
                    </DialogHeader>

                    <form
                        className="space-y-4"
                        onSubmit={openReview}
                        noValidate
                    >
                        {fixedVehicle ? (
                            <div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-sm">
                                <div className="font-medium">
                                    {fixedVehicle.registration_number}
                                </div>
                                {fixedVehicle.current_driver_name ? (
                                    <div className="text-xs text-muted-foreground">
                                        Current primary driver:{' '}
                                        {fixedVehicle.current_driver_name}
                                    </div>
                                ) : null}
                            </div>
                        ) : (
                            <div className="space-y-1.5">
                                <SearchableCombobox
                                    id="assign_vehicle_id"
                                    name="vehicle_id"
                                    label="Own Vehicle"
                                    options={vehicleComboboxOptions}
                                    value={vehicleId}
                                    onValueChange={setVehicleId}
                                    required
                                    clearable={false}
                                    emptyMessage="No active Own Vehicles available."
                                    error={errors.vehicle_id}
                                />
                            </div>
                        )}

                        <div className="space-y-1.5">
                            <SearchablePartySelect
                                id="assign_driver_party_id"
                                name="driver_party_id"
                                label="Driver"
                                options={driverOptions}
                                searchUrl={partiesOptionsUrl}
                                role="driver"
                                createStoreUrl={
                                    canCreateParty ? partiesStoreUrl : undefined
                                }
                                createLabel="Add"
                                createRole="driver"
                                driverModule="ownfleet"
                                value={driverPartyId}
                                onValueChange={setDriverPartyId}
                                onPartyChange={setDriverParty}
                                required
                                emptyMessage="No active Driver-role Parties found."
                                error={errors.driver_party_id}
                            />
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label htmlFor="assign_from_date" required>
                                    Effective Assignment Date
                                </Label>
                                <Input
                                    id="assign_from_date"
                                    type="date"
                                    value={assignedFrom}
                                    onChange={(e) =>
                                        setAssignedFrom(e.target.value)
                                    }
                                    required
                                />
                                <InputError message={errors.assigned_from} />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="assign_to_date">
                                    Effective To Date
                                </Label>
                                <Input
                                    id="assign_to_date"
                                    type="date"
                                    value={assignedTo}
                                    onChange={(e) =>
                                        setAssignedTo(e.target.value)
                                    }
                                />
                                <InputError message={errors.assigned_to} />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="assign_remarks">Remarks</Label>
                            <Input
                                id="assign_remarks"
                                value={remarks}
                                onChange={(e) => setRemarks(e.target.value)}
                                placeholder="Optional assignment handover note"
                            />
                            <InputError message={errors.remarks} />
                        </div>

                        <DialogFooter className="gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => onOpenChange(false)}
                            >
                                Cancel
                            </Button>
                            <Button type="submit" variant="primary">
                                Review Assignment
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <ConfirmationDialog
                open={reviewOpen}
                onOpenChange={setReviewOpen}
                tone={currentDriverName ? 'status' : 'create'}
                size="medium"
                title={
                    currentDriverName
                        ? 'Confirm Primary Driver Change'
                        : 'Confirm Primary Driver Assignment'
                }
                description={`${registrationNumber} · effective ${formatDisplayDate(assignedFrom)}`}
                confirmLabel={
                    currentDriverName ? 'Confirm Driver Change' : undefined
                }
                processing={visit.processing}
                error={
                    Object.keys(visit.errors).length > 0 ? (
                        <ConfirmationErrorSummary
                            subject="The driver assignment"
                            errors={errorMessages(visit.errors)}
                        />
                    ) : undefined
                }
                onConfirm={confirm}
            >
                <div className="grid gap-3 sm:grid-cols-2">
                    <ConfirmationSection
                        title="Vehicle"
                        icon={Truck}
                        tone="business"
                    >
                        <p
                            className="font-mono text-lg font-bold tracking-wide break-all"
                            data-testid="driver-assignment-vehicle"
                        >
                            {registrationNumber}
                        </p>
                        <ConfirmationStatusChange
                            current={
                                <span className="font-medium">
                                    {currentDriverName ?? 'No primary driver'}
                                </span>
                            }
                            next={
                                <span className="font-semibold">
                                    {newDriver?.name ?? '—'}
                                </span>
                            }
                        />
                    </ConfirmationSection>
                    <ConfirmationSection
                        title="New Primary Driver"
                        icon={UserRound}
                    >
                        <ConfirmationInfoGrid
                            items={[
                                {
                                    label: 'Driver',
                                    value: newDriver?.name ?? '—',
                                    span: 'full',
                                },
                                {
                                    label: 'Driver Type',
                                    value: newDriver?.driver_type ? (
                                        <ConfirmationBadge tone="neutral">
                                            {newDriver.driver_type ===
                                            'permanent'
                                                ? 'Permanent'
                                                : 'Temporary'}
                                        </ConfirmationBadge>
                                    ) : null,
                                },
                                {
                                    label: 'DL Valid Until',
                                    value: newDriver?.license_expiry ? (
                                        <DriverLicenceExpiry
                                            expiry={newDriver.license_expiry}
                                        />
                                    ) : null,
                                },
                            ]}
                        />
                    </ConfirmationSection>
                </div>
                <ConfirmationSection
                    title="Assignment Period"
                    icon={CalendarDays}
                >
                    <ConfirmationInfoGrid
                        columns={3}
                        items={[
                            {
                                label: 'Effective From',
                                value: formatDisplayDate(assignedFrom),
                            },
                            {
                                label: 'Effective To',
                                value: assignedTo
                                    ? formatDisplayDate(assignedTo)
                                    : 'Open-ended',
                            },
                            { label: 'Remarks', value: remarks.trim() || '—' },
                        ]}
                    />
                </ConfirmationSection>
                {currentDriverName ? (
                    <ConfirmationNotice
                        tone="info"
                        items={[
                            `${currentDriverName}'s assignment ends one day before ${formatDisplayDate(assignedFrom)}.`,
                            'Assignment history and recorded Trips stay unchanged.',
                        ]}
                    />
                ) : null}
            </ConfirmationDialog>
        </>
    );
}

/** End the active Primary Driver assignment (Rules §49 status change: current → none, effective date). */
export function VehicleDriverRemoveModal({
    open,
    onOpenChange,
    removeUrl,
    registrationNumber,
    driverName,
    defaultDate,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    removeUrl: string;
    registrationNumber: string;
    driverName: string;
    defaultDate: string;
}) {
    const [effectiveDate, setEffectiveDate] = useState(defaultDate);
    const [remarks, setRemarks] = useState('');
    const visit = useConfirmationVisit();

    useEffect(() => {
        if (open) {
            setEffectiveDate(defaultDate);
            setRemarks('');
            visit.clearErrors();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, defaultDate]);

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone="status"
            size="medium"
            title="Remove Primary Driver"
            description={`End ${driverName}'s assignment on ${registrationNumber}.`}
            confirmLabel="Confirm Removal"
            processing={visit.processing}
            confirmDisabled={effectiveDate === ''}
            error={
                Object.keys(visit.errors).length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The driver"
                        outcome="removed"
                        errors={errorMessages(visit.errors)}
                        hint={null}
                    />
                ) : undefined
            }
            onConfirm={() =>
                visit.submit(
                    'post',
                    removeUrl,
                    {
                        effective_date: effectiveDate,
                        remarks: remarks.trim() || null,
                    },
                    { onSuccess: () => onOpenChange(false) },
                )
            }
        >
            <ConfirmationInfoGrid
                items={[
                    { label: 'Vehicle', value: registrationNumber },
                    { label: 'Primary Driver', value: driverName },
                ]}
            />
            <ConfirmationStatusChange
                current={
                    <ConfirmationBadge tone="success">
                        Assigned
                    </ConfirmationBadge>
                }
                next={
                    <ConfirmationBadge tone="danger">
                        Unassigned
                    </ConfirmationBadge>
                }
                effectiveDate={
                    effectiveDate ? formatDisplayDate(effectiveDate) : undefined
                }
            />
            <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                    <Label htmlFor="remove_effective_date" required>
                        Effective End Date
                    </Label>
                    <Input
                        id="remove_effective_date"
                        type="date"
                        value={effectiveDate}
                        disabled={visit.processing}
                        onChange={(e) => setEffectiveDate(e.target.value)}
                    />
                    <InputError message={visit.errors.effective_date} />
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="remove_remarks">Remarks</Label>
                    <Input
                        id="remove_remarks"
                        value={remarks}
                        disabled={visit.processing}
                        onChange={(e) => setRemarks(e.target.value)}
                        placeholder="Reason for driver removal"
                    />
                    <InputError message={visit.errors.remarks} />
                </div>
            </div>
            <ConfirmationNotice
                tone="info"
                items={[
                    'The vehicle has no primary driver after this date until a new one is assigned.',
                    'Assignment history and recorded Trips stay unchanged.',
                ]}
            />
        </ConfirmationDialog>
    );
}
