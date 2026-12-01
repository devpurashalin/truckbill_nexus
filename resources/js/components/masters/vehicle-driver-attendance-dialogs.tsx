import { useEffect, useState } from 'react';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationNotice,
    ConfirmationStatusChange,
} from '@/components/form-confirmation/confirmation-layout';
import {
    errorMessages,
    useConfirmationVisit,
} from '@/components/form-confirmation/use-confirmation-visit';
import InputError from '@/components/input-error';
import {
    SearchablePartySelect,
    type PartyOption,
} from '@/components/searchable-party-select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDisplayDate } from '@/lib/dates';

export type AttendanceTarget = {
    vehicle_id: string;
    registration_number: string;
    primary_driver_party_id: string | null;
    primary_driver_name: string | null;
    status: 'present' | 'absent' | 'substitute' | 'no_work_day' | 'unassigned';
    status_label: string;
    temporary_driver_party_id: string | null;
    temporary_driver_name: string | null;
    remarks: string | null;
    active_trip_lr: string | null;
    clear_url: string;
};

type ExceptionStatus = 'ABSENT' | 'NO_WORK_DAY';

const INLINE_FIELDS = ['status', 'temporary_driver_party_id', 'remarks'];

function CurrentAttendance({ target }: { target: AttendanceTarget }) {
    return (
        <ConfirmationBadge
            tone={target.status === 'present' ? 'success' : 'warning'}
        >
            {target.status_label}
        </ConfirmationBadge>
    );
}

function AttendanceSubject({
    target,
    attendanceDate,
}: {
    target: AttendanceTarget;
    attendanceDate: string;
}) {
    return (
        <ConfirmationInfoGrid
            columns={4}
            items={[
                { label: 'Vehicle', value: target.registration_number },
                {
                    label: 'Attendance Date',
                    value: formatDisplayDate(attendanceDate),
                },
                {
                    label: 'Primary Driver',
                    value: target.primary_driver_name ?? '—',
                },
                { label: 'Active Trip', value: target.active_trip_lr ?? '—' },
            ]}
        />
    );
}

/** Mark or edit a daily attendance exception (Rules §49 status change: current → exception on the attendance date). */
export function AttendanceExceptionDialog({
    target,
    onClose,
    attendanceDate,
    markUrl,
    driverOptions,
    busyDriverIds,
    partiesOptionsUrl,
    partiesStoreUrl,
}: {
    target: AttendanceTarget | null;
    onClose: () => void;
    attendanceDate: string;
    markUrl: string;
    driverOptions: PartyOption[];
    busyDriverIds: Record<string, string>;
    partiesOptionsUrl: string;
    partiesStoreUrl?: string;
}) {
    const [status, setStatus] = useState<ExceptionStatus>('ABSENT');
    const [substituteId, setSubstituteId] = useState('');
    const [substitute, setSubstitute] = useState<PartyOption | null>(null);
    const [remarks, setRemarks] = useState('');
    const visit = useConfirmationVisit();

    useEffect(() => {
        if (target) {
            setStatus(
                target.status === 'no_work_day' ? 'NO_WORK_DAY' : 'ABSENT',
            );
            setSubstituteId(target.temporary_driver_party_id ?? '');
            setSubstitute(null);
            setRemarks(target.remarks ?? '');
            visit.clearErrors();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [target]);

    if (target === null) {
        return null;
    }

    const substituteName =
        substitute?.name ??
        driverOptions.find((driver) => driver.id === substituteId)?.name ??
        (substituteId === target.temporary_driver_party_id
            ? target.temporary_driver_name
            : null);
    const nextLabel =
        status === 'NO_WORK_DAY'
            ? 'No Work Day'
            : substituteId
              ? 'Absent · Substitute'
              : 'Absent';
    const busyHint = substituteId ? busyDriverIds[substituteId] : undefined;
    const summaryErrors = errorMessages(visit.errors, INLINE_FIELDS);

    return (
        <ConfirmationDialog
            open
            onOpenChange={(next) => {
                if (!next) {
                    onClose();
                }
            }}
            tone="status"
            size="medium"
            title={`Attendance Exception — ${target.registration_number}`}
            description="Assigned primary drivers count as Present unless an exception is saved for the date."
            confirmLabel="Save Attendance"
            processing={visit.processing}
            error={
                summaryErrors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The attendance exception"
                        errors={summaryErrors}
                        hint={null}
                    />
                ) : undefined
            }
            onConfirm={() =>
                visit.submit(
                    'post',
                    markUrl,
                    {
                        vehicle_id: target.vehicle_id,
                        attendance_date: attendanceDate,
                        status,
                        temporary_driver_party_id:
                            status === 'ABSENT' && substituteId
                                ? substituteId
                                : null,
                        remarks: remarks.trim() || null,
                    },
                    { onSuccess: onClose },
                )
            }
        >
            <AttendanceSubject
                target={target}
                attendanceDate={attendanceDate}
            />
            <ConfirmationStatusChange
                current={<CurrentAttendance target={target} />}
                next={
                    <ConfirmationBadge tone="warning">
                        {nextLabel}
                    </ConfirmationBadge>
                }
                effectiveDate={formatDisplayDate(attendanceDate)}
            />
            <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                    <Label htmlFor="att_status" required>
                        Attendance Exception
                    </Label>
                    <select
                        id="att_status"
                        value={status}
                        disabled={visit.processing}
                        onChange={(e) => {
                            const next = e.target.value as ExceptionStatus;
                            setStatus(next);
                            if (next === 'NO_WORK_DAY') {
                                setSubstituteId('');
                                setSubstitute(null);
                            }
                        }}
                        className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    >
                        <option value="ABSENT">Absent</option>
                        <option value="NO_WORK_DAY">No Work Day</option>
                    </select>
                    <InputError message={visit.errors.status} />
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="att_remarks">Remarks</Label>
                    <Input
                        id="att_remarks"
                        value={remarks}
                        disabled={visit.processing}
                        onChange={(e) => setRemarks(e.target.value)}
                        placeholder="Optional attendance remark"
                    />
                    <InputError message={visit.errors.remarks} />
                </div>
                {status === 'ABSENT' ? (
                    <div className="space-y-1.5 sm:col-span-2">
                        <SearchablePartySelect
                            id="att_substitute_driver"
                            name="temporary_driver_party_id"
                            label="Substitute Driver (Optional)"
                            options={driverOptions.filter(
                                (driver) =>
                                    driver.id !==
                                    target.primary_driver_party_id,
                            )}
                            searchUrl={partiesOptionsUrl}
                            role="driver"
                            createStoreUrl={partiesStoreUrl}
                            createLabel="Add"
                            createRole="driver"
                            driverModule="ownfleet"
                            value={substituteId}
                            onValueChange={setSubstituteId}
                            onPartyChange={setSubstitute}
                            emptyMessage="No available substitute drivers."
                            error={visit.errors.temporary_driver_party_id}
                        />
                    </div>
                ) : null}
            </div>
            <ConfirmationNotice
                tone={busyHint ? 'warning' : 'info'}
                items={[
                    ...(busyHint ? [`Warning: ${busyHint}`] : []),
                    status === 'NO_WORK_DAY'
                        ? 'No driver is counted for this vehicle on this date.'
                        : substituteName
                          ? `${substituteName} drives this vehicle on this date; the primary driver assignment stays unchanged.`
                          : 'The primary driver is recorded as absent; the assignment stays unchanged.',
                ]}
                testId="attendance-exception-outcome"
            />
        </ConfirmationDialog>
    );
}

/** Clear a saved attendance exception so the primary driver counts as Present again. */
export function AttendanceResetDialog({
    target,
    onClose,
    attendanceDate,
}: {
    target: AttendanceTarget | null;
    onClose: () => void;
    attendanceDate: string;
}) {
    const visit = useConfirmationVisit();

    if (target === null) {
        return null;
    }

    return (
        <ConfirmationDialog
            open
            onOpenChange={(next) => {
                if (!next) {
                    onClose();
                }
            }}
            tone="status"
            size="compact"
            title="Reset Attendance to Present"
            description={`${target.registration_number} · ${formatDisplayDate(attendanceDate)}`}
            confirmLabel="Reset to Present"
            processing={visit.processing}
            error={
                Object.keys(visit.errors).length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The attendance"
                        outcome="reset"
                        errors={errorMessages(visit.errors)}
                        hint={null}
                    />
                ) : undefined
            }
            onConfirm={() =>
                visit.submit(
                    'delete',
                    target.clear_url,
                    { attendance_date: attendanceDate },
                    { onSuccess: onClose },
                )
            }
        >
            <ConfirmationInfoGrid
                items={[
                    {
                        label: 'Primary Driver',
                        value: target.primary_driver_name ?? '—',
                    },
                    {
                        label: 'Substitute Driver',
                        value: target.temporary_driver_name ?? '—',
                    },
                ]}
            />
            <ConfirmationStatusChange
                current={<CurrentAttendance target={target} />}
                next={
                    <ConfirmationBadge tone="success">
                        Present (Assigned)
                    </ConfirmationBadge>
                }
            />
            <ConfirmationNotice
                tone="info"
                items={[
                    target.temporary_driver_name
                        ? `${target.temporary_driver_name} is no longer recorded as the substitute for this date.`
                        : 'The saved exception and its remark are cleared for this date.',
                ]}
            />
        </ConfirmationDialog>
    );
}
