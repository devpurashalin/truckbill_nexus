import { router } from '@inertiajs/react';
import { FileText } from 'lucide-react';
import { useState } from 'react';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import { FinancialValue } from '@/components/form-confirmation/confirmation-financials';
import {
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationNotice,
    ConfirmationSection,
    ConfirmationStatusChange,
} from '@/components/form-confirmation/confirmation-layout';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDisplayDate } from '@/lib/dates';

/** Bilty identification shared by cancel, delete and status-change confirmations. */
export type BiltyActionSubject = {
    lrNumber: string;
    lrDate: string | null;
    workflow: string | null;
    isOwnFleet: boolean;
    customer: string | null;
    from: string | null;
    to: string | null;
    vehicle: string | null;
    statusLabel: string;
    /** Null when the operator cannot view freight. */
    freightTotal: string | null;
    linkedGroupNumber: string | null;
};

type VisitErrors = Record<string, string>;

function useBiltyActionVisit(onSuccess: () => void) {
    const [processing, setProcessing] = useState(false);
    const [errors, setErrors] = useState<VisitErrors>({});
    const handlers = {
        preserveScroll: true,
        onStart: () => {
            setProcessing(true);
            setErrors({});
        },
        onSuccess,
        onError: (visitErrors: VisitErrors) => setErrors(visitErrors),
        onFinish: () => setProcessing(false),
    };

    return { processing, errors, handlers };
}

function otherErrors(errors: VisitErrors, exclude: string): string[] {
    return [
        ...new Set(
            Object.entries(errors)
                .filter(([field]) => field !== exclude)
                .map(([, message]) => message),
        ),
    ];
}

function BiltySubjectSection({
    subject,
    tone,
}: {
    subject: BiltyActionSubject;
    tone: 'destructive' | 'business';
}) {
    return (
        <ConfirmationSection title="Bilty" icon={FileText} tone={tone}>
            <ConfirmationInfoGrid
                columns={3}
                items={[
                    { label: 'Bilty No.', value: subject.lrNumber },
                    {
                        label: 'Bilty Date',
                        value: formatDisplayDate(subject.lrDate),
                    },
                    { label: 'Workflow', value: subject.workflow },
                    { label: 'Customer', value: subject.customer },
                    {
                        label: 'Route',
                        value:
                            subject.from || subject.to
                                ? `${subject.from ?? '—'} → ${subject.to ?? '—'}`
                                : null,
                    },
                    { label: 'Vehicle', value: subject.vehicle },
                    {
                        label: 'Status',
                        value: (
                            <ConfirmationBadge tone="neutral">
                                {subject.statusLabel}
                            </ConfirmationBadge>
                        ),
                    },
                    {
                        label: 'Linked Bilty',
                        value: subject.linkedGroupNumber,
                    },
                    {
                        label: 'Customer Freight',
                        value:
                            subject.freightTotal !== null ? (
                                <FinancialValue
                                    value={subject.freightTotal}
                                    role="customerFreight"
                                />
                            ) : null,
                    },
                ]}
            />
        </ConfirmationSection>
    );
}

function removalConsequences(
    action: 'cancel' | 'delete',
    subject: BiltyActionSubject,
): string[] {
    if (action === 'cancel') {
        return [
            'The Bilty is marked Cancelled and can no longer be edited. This cannot be undone.',
            'The remark is recorded in the audit history.',
            'Delivered Bilties and Bilties with dependent records cannot be cancelled; eligibility is re-checked on confirm.',
        ];
    }

    return [
        'The pending Bilty is removed from the Bilty Register. This cannot be undone.',
        ...(subject.linkedGroupNumber
            ? [
                  `Every Bilty in Linked Bilty ${subject.linkedGroupNumber} is deleted together with this Bilty.`,
              ]
            : []),
        ...(subject.isOwnFleet
            ? ['A pending Trip planned for this Bilty is removed with it.']
            : []),
        'The remark is recorded in the audit history.',
    ];
}

/** Cancel or soft-delete a Bilty with a mandatory remark (Rules §49). Mounted only while open. */
export function BiltyRemovalDialog({
    action,
    subject,
    url,
    onClose,
}: {
    action: 'cancel' | 'delete';
    subject: BiltyActionSubject;
    url: string;
    onClose: () => void;
}) {
    const { processing, errors, handlers } = useBiltyActionVisit(onClose);
    const isCancel = action === 'cancel';
    const failures = otherErrors(errors, 'remark');

    return (
        <ConfirmationDialog
            open
            onOpenChange={(open) => {
                if (!open) {
                    onClose();
                }
            }}
            tone={isCancel ? 'cancel' : 'delete'}
            size="medium"
            title={
                isCancel
                    ? `Cancel Bilty ${subject.lrNumber}?`
                    : `Delete Pending Bilty ${subject.lrNumber}?`
            }
            description={
                isCancel
                    ? 'Review the Bilty and enter the cancellation remark.'
                    : 'Review the Bilty and enter the deletion remark.'
            }
            processing={processing}
            error={
                failures.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The Bilty"
                        errors={failures}
                    />
                ) : undefined
            }
            reason={{
                label: isCancel ? 'Cancellation Remark' : 'Deletion Remark',
                placeholder: isCancel
                    ? 'Reason for cancellation'
                    : 'Reason for deletion',
                error: errors.remark ?? null,
            }}
            onConfirm={(remark) => {
                const data = { remark: remark ?? '' };
                if (isCancel) {
                    router.post(url, data, handlers);
                } else {
                    router.delete(url, { ...handlers, data });
                }
            }}
        >
            <BiltySubjectSection subject={subject} tone="destructive" />
            <ConfirmationNotice
                tone="danger"
                title="Consequences"
                testId="bilty-removal-consequences"
                items={removalConsequences(action, subject)}
            />
        </ConfirmationDialog>
    );
}

const STATUS_LABEL: Record<string, string> = {
    in_progress: 'In Progress',
    delivered: 'Delivered',
};

/** OwnFleet Bilty status change with Trip odometer capture (Rules §49). Mounted only while open. */
export function BiltyStatusChangeDialog({
    subject,
    nextStatus,
    url,
    defaultStartingOdometer,
    onClose,
}: {
    subject: BiltyActionSubject;
    nextStatus: string;
    url: string;
    defaultStartingOdometer?: string | null;
    onClose: () => void;
}) {
    const { processing, errors, handlers } = useBiltyActionVisit(onClose);
    const [odometer, setOdometer] = useState(
        nextStatus === 'in_progress' ? (defaultStartingOdometer ?? '') : '',
    );
    const [remark, setRemark] = useState('');
    const odometerField =
        nextStatus === 'in_progress'
            ? { key: 'starting_odometer', label: 'Starting Odometer (KM)' }
            : nextStatus === 'delivered'
              ? { key: 'ending_odometer', label: 'Ending Odometer (KM)' }
              : null;
    const nextLabel = STATUS_LABEL[nextStatus] ?? nextStatus;
    const failures = otherErrors(errors, odometerField?.key ?? '');

    const submit = () => {
        const payload: Record<string, string> = {
            status: nextStatus,
            remark: remark.trim(),
        };
        if (odometerField && odometer.trim() !== '') {
            payload[odometerField.key] = odometer.trim();
        }
        router.post(url, payload, handlers);
    };

    return (
        <ConfirmationDialog
            open
            onOpenChange={(open) => {
                if (!open) {
                    onClose();
                }
            }}
            tone="status"
            size="medium"
            title={`Change Bilty Status to ${nextLabel}?`}
            description="The linked Trip status updates with this change."
            processing={processing}
            error={
                failures.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The status"
                        errors={failures}
                    />
                ) : undefined
            }
            onConfirm={submit}
        >
            <BiltySubjectSection subject={subject} tone="business" />
            <ConfirmationStatusChange
                current={
                    <ConfirmationBadge tone="neutral">
                        {subject.statusLabel}
                    </ConfirmationBadge>
                }
                next={
                    <ConfirmationBadge
                        tone={nextStatus === 'delivered' ? 'success' : 'info'}
                    >
                        {nextLabel}
                    </ConfirmationBadge>
                }
            />
            <div className="grid gap-3 sm:grid-cols-2">
                {odometerField ? (
                    <div className="space-y-1">
                        <Label htmlFor="bilty-status-odometer">
                            {odometerField.label}
                        </Label>
                        <Input
                            id="bilty-status-odometer"
                            value={odometer}
                            onChange={(event) =>
                                setOdometer(event.target.value)
                            }
                            inputMode="numeric"
                            disabled={processing}
                            aria-invalid={
                                Boolean(errors[odometerField.key]) || undefined
                            }
                        />
                        {errors[odometerField.key] ? (
                            <p className="text-sm text-destructive">
                                {errors[odometerField.key]}
                            </p>
                        ) : null}
                    </div>
                ) : null}
                <div className="space-y-1">
                    <Label htmlFor="bilty-status-remark">Remark</Label>
                    <Input
                        id="bilty-status-remark"
                        value={remark}
                        onChange={(event) => setRemark(event.target.value)}
                        placeholder="Optional remark"
                        maxLength={1000}
                        disabled={processing}
                    />
                </div>
            </div>
        </ConfirmationDialog>
    );
}
