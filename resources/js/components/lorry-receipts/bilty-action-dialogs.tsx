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
} from '@/components/form-confirmation/confirmation-layout';
import {
    OwnFleetTripMovementDialog,
    type OwnFleetTripPlan,
} from '@/components/ownfleet/ownfleet-trip-action-dialogs';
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

/** OwnFleet Bilty status change & delivery marking (+ POD) matching legacy OwnFleet flow (Rules §49). Mounted only while open. */
export function BiltyStatusChangeDialog({
    subject,
    nextStatus,
    url,
    defaultStartingOdometer,
    tripTypeLabel = 'One Way',
    driverName = null,
    startingOdometer = null,
    returnTo = 'index',
    plan,
    onClose,
}: {
    subject: BiltyActionSubject;
    nextStatus: string;
    url: string;
    defaultStartingOdometer?: string | null;
    tripTypeLabel?: string;
    driverName?: string | null;
    startingOdometer?: string | null;
    returnTo?: 'index' | 'expenses' | 'show';
    plan?: OwnFleetTripPlan;
    onClose: () => void;
}) {
    const kind = nextStatus === 'delivered' ? 'complete' : 'dispatch';

    return (
        <OwnFleetTripMovementDialog
            kind={kind}
            endpoint={{ type: 'bilty', url, returnTo }}
            subject={{
                biltyNumbers: [subject.lrNumber],
                tripTypeLabel: tripTypeLabel,
                statusLabel: subject.statusLabel,
                customer: subject.customer,
                vehicle: subject.vehicle,
                driver: driverName,
                from: subject.from,
                to: subject.to,
                departureAt: plan?.startAt ?? formatDisplayDate(subject.lrDate),
                startingOdometer: startingOdometer,
                freightTotal: subject.freightTotal,
            }}
            currentStatusLabel={subject.statusLabel}
            plan={{
                plannedStartingOdometer:
                    plan?.plannedStartingOdometer ?? defaultStartingOdometer,
                expectedDistance: plan?.expectedDistance,
                startAt: plan?.startAt ?? formatDisplayDate(subject.lrDate),
                startAtInput: plan?.startAtInput,
                expectedEndAt: plan?.expectedEndAt,
                expectedEndAtInput: plan?.expectedEndAtInput,
                hasPod: plan?.hasPod,
                podCount: plan?.podCount,
            }}
            onClose={onClose}
        />
    );
}
