import { FormConfirmationDialog } from '@/components/form-confirmation/form-confirmation-dialog';
import { PartyMasterFormFields } from '@/components/masters/party-master/party-master-form-fields';
import { buildPartyCreateReview } from '@/components/masters/party-master/party-master-review';
import { derivePartyFieldModel } from '@/components/masters/party-master/party-role-field-model';
import { useTransporterTdsPreview } from '@/components/masters/party-master/use-transporter-tds-preview';
import {
    buildPartyStorePayload,
    EMPTY_PARTY_BASIC,
    initialDriver,
    initialTransporter,
    roleIndexMap,
    type DriverAttrs,
    type PartyBasicValues,
    type TransporterAttrs,
} from '@/components/masters/party-master/party-master-types';
import { QuickAddSheet } from '@/components/quick-add-sheet';
import type { PartyOption } from '@/components/searchable-party-select';
import type { DriverModule } from '@/lib/driver-type';
import { readCanQuickCreateGeography } from '@/lib/geography-permissions';
import { getCsrfToken } from '@/lib/csrf';
import type { WorkspaceShare } from '@/types/workspace';
import { usePage } from '@inertiajs/react';
import { useMemo, useState } from 'react';

export type QuickCreatePartyRole =
    | 'customer'
    | 'consignor'
    | 'consignee'
    | 'transporter'
    | 'truck_owner'
    | 'driver'
    | 'pump_vendor'
    | 'general_vendor';

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    storeUrl: string;
    role: QuickCreatePartyRole;
    onCreated: (party: PartyOption) => void;
    tdsPreviewUrl?: string;
    /** Operation creating the driver; Broker drivers are always Temporary. */
    driverModule?: DriverModule;
};

const DEFAULT_TDS_PREVIEW_URL = '/parties/tds-preview';

const ROLE_TITLES: Record<QuickCreatePartyRole, string> = {
    customer: 'Customer',
    consignor: 'Consignor',
    consignee: 'Consignee',
    transporter: 'Agency / Transporter',
    truck_owner: 'Truck Owner',
    driver: 'Driver',
    pump_vendor: 'Pump Vendor',
    general_vendor: 'General Vendor',
};

function normalizeErrors(
    errors: Record<string, string[] | string> | undefined,
): Record<string, string> {
    if (!errors) {
        return {};
    }

    return Object.fromEntries(
        Object.entries(errors).map(([key, value]) => [
            key,
            Array.isArray(value) ? (value[0] ?? '') : value,
        ]),
    );
}

/**
 * Inline Party master create for Bilty / Hire selectors (legacy quick-add modal equivalent).
 * Posts JSON so the parent operational form stays mounted.
 */
export function QuickCreatePartySheet({
    open,
    onOpenChange,
    storeUrl,
    role,
    onCreated,
    tdsPreviewUrl = DEFAULT_TDS_PREVIEW_URL,
    driverModule,
}: Props) {
    const pageProps = usePage<{ workspace?: WorkspaceShare }>().props;
    const canQuickCreateGeography = readCanQuickCreateGeography(pageProps);
    const ownFleetDriversEnabled =
        pageProps.workspace?.capabilities?.ownfleet_drivers_enabled ?? true;
    const driverTypeSelectable =
        ownFleetDriversEnabled && driverModule !== 'broker';
    const defaultDriverAttrs = (): DriverAttrs => ({
        ...initialDriver(undefined),
        driver_type: driverTypeSelectable ? 'permanent' : 'temporary',
    });
    const title = ROLE_TITLES[role];
    const selectedRoles = useMemo(() => [role], [role]);
    const roleIndex = useMemo(
        () => roleIndexMap(selectedRoles),
        [selectedRoles],
    );
    const fieldModel = derivePartyFieldModel(selectedRoles);

    const [basic, setBasic] = useState<PartyBasicValues>(EMPTY_PARTY_BASIC);
    const [transporter, setTransporter] = useState<TransporterAttrs>(() =>
        initialTransporter(undefined),
    );
    const [selectedDriver, setDriver] =
        useState<DriverAttrs>(defaultDriverAttrs);
    // The module can change after mount (e.g. Vehicle ownership), so a hidden type is derived, not stored.
    const driver = useMemo<DriverAttrs>(
        () =>
            driverTypeSelectable
                ? selectedDriver
                : { ...selectedDriver, driver_type: 'temporary' },
        [driverTypeSelectable, selectedDriver],
    );
    const [pan, setPan] = useState('');
    const [stateId, setStateId] = useState('');
    const [cityId, setCityId] = useState('');
    const [state, setState] = useState('');
    const [city, setCity] = useState('');
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [formError, setFormError] = useState<string | null>(null);
    const [processing, setProcessing] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);

    const roleOptions = useMemo(
        () => [{ value: role, label: title }],
        [role, title],
    );

    const tdsPreview = useTransporterTdsPreview({
        url: tdsPreviewUrl,
        enabled: open && fieldModel.needsTransporter,
        pan,
        transporter,
    });

    const reviewSections = useMemo(
        () =>
            buildPartyCreateReview({
                selectedRoles,
                roleLabel: () => title,
                basic,
                state,
                city,
                pan,
                transporter,
                driver,
                tds: {
                    rate: tdsPreview.applicableRate,
                    loading: tdsPreview.ready && tdsPreview.loading,
                },
            }),
        [
            selectedRoles,
            title,
            basic,
            state,
            city,
            pan,
            transporter,
            driver,
            tdsPreview.applicableRate,
            tdsPreview.ready,
            tdsPreview.loading,
        ],
    );

    const reset = () => {
        setBasic(EMPTY_PARTY_BASIC);
        setTransporter(initialTransporter(undefined));
        setDriver(defaultDriverAttrs());
        setPan('');
        setStateId('');
        setCityId('');
        setState('');
        setCity('');
        setErrors({});
        setFormError(null);
        setConfirmOpen(false);
        setProcessing(false);
    };

    const handleOpenChange = (next: boolean) => {
        if (!next) {
            reset();
        }
        onOpenChange(next);
    };

    const openConfirm = () => {
        setFormError(null);
        setErrors({});
        setConfirmOpen(true);
    };

    const submit = async () => {
        setProcessing(true);
        setFormError(null);
        setErrors({});

        const payload = buildPartyStorePayload(
            selectedRoles,
            basic,
            transporter,
            driver,
            pan,
            {
                state,
                city,
                state_id: stateId,
                city_id: cityId,
            },
            fieldModel,
        );

        try {
            const response = await fetch(storeUrl, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-CSRF-TOKEN': getCsrfToken(),
                    'X-XSRF-TOKEN': getCsrfToken(),
                },
                credentials: 'same-origin',
                body: JSON.stringify({
                    ...payload,
                    ...(role === 'driver' && driverModule
                        ? { module_context: driverModule }
                        : {}),
                }),
            });

            const json = (await response.json().catch(() => null)) as {
                data?: PartyOption;
                message?: string;
                errors?: Record<string, string[] | string>;
            } | null;

            if (!response.ok) {
                if (json?.errors) {
                    setErrors(normalizeErrors(json.errors));
                }
                setFormError(
                    json?.message ??
                        (response.status === 422
                            ? 'Please correct the highlighted fields.'
                            : 'Unable to create party.'),
                );
                setConfirmOpen(false);
                return;
            }

            const created = json?.data;
            if (!created?.id) {
                setFormError('Party created but response was incomplete.');
                setConfirmOpen(false);
                return;
            }

            onCreated({
                id: created.id,
                name: created.name,
                short_name: created.short_name ?? null,
                city: created.city ?? null,
                state: created.state ?? null,
                contact_number: created.contact_number ?? null,
            });
            handleOpenChange(false);
        } catch {
            setFormError('Unable to create party.');
            setConfirmOpen(false);
        } finally {
            setProcessing(false);
        }
    };

    const isDriver = role === 'driver';

    return (
        <>
            <QuickAddSheet
                open={open}
                onOpenChange={handleOpenChange}
                title={`Add ${title}`}
                description={`Create a branch-visible ${title.toLowerCase()} and return to the current form with it selected.`}
                size={isDriver ? 'driver' : 'party'}
                onSubmit={openConfirm}
                submitLabel="Review & Create"
                processing={processing}
                formError={formError}
            >
                <PartyMasterFormFields
                    idPrefix="quick-party-"
                    variant="sheet"
                    nativeForm={false}
                    errors={errors}
                    roleOptions={roleOptions}
                    selectedRoles={selectedRoles}
                    rolesLocked
                    basic={basic}
                    onBasicChange={(patch) =>
                        setBasic((current) => ({
                            ...current,
                            ...patch,
                        }))
                    }
                    stateId={stateId}
                    cityId={cityId}
                    state={state}
                    city={city}
                    onGeographyChange={(next) => {
                        setStateId(next.state_id);
                        setCityId(next.city_id);
                        setState(next.state);
                        setCity(next.city);
                    }}
                    canQuickCreateGeography={canQuickCreateGeography}
                    roleIndex={roleIndex}
                    pan={pan}
                    setPan={setPan}
                    transporter={transporter}
                    setTransporter={setTransporter}
                    driver={driver}
                    setDriver={setDriver}
                    driverTypeSelectable={driverTypeSelectable}
                    tdsPreview={
                        fieldModel.needsTransporter ? tdsPreview : undefined
                    }
                />
            </QuickAddSheet>

            <FormConfirmationDialog
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                title={`Confirm create ${title}`}
                description="Review the new master before saving. The Bilty form stays open."
                mode="create"
                sections={reviewSections}
                warnings={
                    fieldModel.needsTransporter ? tdsPreview.warnings : []
                }
                processing={processing}
                onConfirm={() => {
                    void submit();
                }}
            />
        </>
    );
}
