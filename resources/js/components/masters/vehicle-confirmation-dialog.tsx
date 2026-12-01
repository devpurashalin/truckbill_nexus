import { CalendarDays, CircleDot, Truck, User, UserRound } from 'lucide-react';
import { ChangeComparisonTable } from '@/components/form-confirmation/change-comparison-table';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import {
    ConfirmationEditRemark,
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationSection,
} from '@/components/form-confirmation/confirmation-layout';
import type { ChangeReview } from '@/components/form-confirmation/types';
import { DriverLicenceExpiry } from '@/components/masters/driver-licence-expiry';
import { formatDisplayDate } from '@/lib/dates';
import { formatWeightMt } from '@/lib/display-format';

export type VehicleReview = {
    truckNumber: string;
    ownership: 'market' | 'own';
    truckType: string | null;
    truckOwner: string | null;
    driver: string | null;
    driverLicenceExpiry: string | null;
    registrationDate: string | null;
    /** Own vehicles only. */
    vehicleType: string | null;
    capacityMt: string | null;
    tyreLayout: string | null;
};

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    vehicle: VehicleReview;
    /** Edit mode: changed fields and the mandatory audit remark replace the full review. */
    edit?: { changes: ChangeReview[]; remark: string };
    description?: string;
    processing: boolean;
    errors: string[];
    onConfirm: () => void;
};

/**
 * Truck confirmation (Rules §49): create shows Market owner + driver or Own specifications + tyre
 * layout; edit shows the changed fields and remark.
 */
export function VehicleConfirmationDialog({
    open,
    onOpenChange,
    vehicle,
    edit,
    description = 'Create this truck and select it on the form.',
    processing,
    errors,
    onConfirm,
}: Props) {
    const isOwn = vehicle.ownership === 'own';

    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone={edit ? 'update' : 'create'}
            size="medium"
            title={edit ? 'Confirm Truck Update' : 'Confirm Truck'}
            description={description}
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The truck"
                        errors={errors}
                    />
                ) : undefined
            }
            onConfirm={onConfirm}
        >
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/30 px-4 py-3">
                <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">
                        Truck Number
                    </p>
                    <p
                        className="font-mono text-2xl font-bold tracking-wide break-all text-foreground"
                        data-testid="confirmation-truck-number"
                    >
                        {vehicle.truckNumber}
                    </p>
                </div>
                <ConfirmationBadge
                    tone={isOwn ? 'success' : 'info'}
                    testId="vehicle-ownership"
                >
                    {isOwn ? 'Own Vehicle' : 'Market Vehicle'}
                </ConfirmationBadge>
            </div>

            {edit ? (
                <>
                    {edit.changes.length > 0 ? (
                        <ChangeComparisonTable changes={edit.changes} />
                    ) : (
                        <p className="text-sm text-muted-foreground">
                            No field changes detected.
                        </p>
                    )}
                    <ConfirmationEditRemark remark={edit.remark} />
                </>
            ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                    <ConfirmationSection title="Vehicle" icon={Truck}>
                        <ConfirmationInfoGrid
                            items={[
                                {
                                    label: 'Truck Type',
                                    value: vehicle.truckType,
                                },
                                {
                                    label: 'Vehicle Type',
                                    value: isOwn ? vehicle.vehicleType : null,
                                },
                                {
                                    label: 'Capacity',
                                    value:
                                        isOwn && vehicle.capacityMt
                                            ? formatWeightMt(vehicle.capacityMt)
                                            : null,
                                },
                                {
                                    label: 'Ownership',
                                    value: isOwn ? 'Own Fleet' : 'Market',
                                },
                            ]}
                        />
                    </ConfirmationSection>

                    {isOwn ? null : (
                        <ConfirmationSection
                            title="Truck Owner"
                            icon={UserRound}
                            tone="business"
                        >
                            <ConfirmationInfoGrid
                                columns={1}
                                items={[
                                    {
                                        label: 'Owner',
                                        value:
                                            vehicle.truckOwner ??
                                            'Not selected',
                                    },
                                ]}
                            />
                        </ConfirmationSection>
                    )}

                    {vehicle.driver ? (
                        <ConfirmationSection
                            title={isOwn ? 'Primary Driver' : 'Driver'}
                            icon={User}
                        >
                            <ConfirmationInfoGrid
                                items={[
                                    {
                                        label: 'Name',
                                        value: vehicle.driver,
                                        span: 'full',
                                    },
                                    {
                                        label: 'DL Valid Until',
                                        value: vehicle.driverLicenceExpiry ? (
                                            <DriverLicenceExpiry
                                                expiry={
                                                    vehicle.driverLicenceExpiry
                                                }
                                            />
                                        ) : null,
                                        span: 'full',
                                    },
                                ]}
                            />
                        </ConfirmationSection>
                    ) : null}

                    {vehicle.registrationDate ? (
                        <ConfirmationSection
                            title="Registration"
                            icon={CalendarDays}
                        >
                            <ConfirmationInfoGrid
                                columns={1}
                                items={[
                                    {
                                        label: 'Registration Date',
                                        value: formatDisplayDate(
                                            vehicle.registrationDate,
                                        ),
                                    },
                                ]}
                            />
                        </ConfirmationSection>
                    ) : null}

                    {isOwn ? (
                        <ConfirmationSection
                            title="Tyre Layout"
                            icon={CircleDot}
                        >
                            <ConfirmationInfoGrid
                                columns={1}
                                items={[
                                    {
                                        label: 'Layout',
                                        value: vehicle.tyreLayout,
                                    },
                                ]}
                            />
                        </ConfirmationSection>
                    ) : null}
                </div>
            )}
        </ConfirmationDialog>
    );
}
