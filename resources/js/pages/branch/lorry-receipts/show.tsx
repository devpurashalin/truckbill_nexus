import { Form, Head, Link, router, usePage } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import {
    ArrowLeft,
    ArrowRightLeft,
    FileText,
    FolderOpen,
    Pencil,
    Printer,
    Receipt,
    Trash2,
    Truck,
    Wallet,
} from 'lucide-react';
import { AppIconAction } from '@/components/app-icon-action';
import {
    FbCompactTable,
    FbDetailCard,
    FbDetailLayout,
    FbDetailPage,
    FbLrFinancialSummary,
    FbInfoGrid,
    FbInfoItem,
} from '@/components/fb-detail';
import {
    DocumentDrawer,
    DocumentSectionList,
    type DocumentDrawerProps,
} from '@/components/masters/document-drawer';
import { WorkspaceStatusBadge } from '@/components/workspace-status-badge';
import {
    formatAmount,
    formatKgAsMt,
    formatQuantity,
} from '@/lib/display-format';
import { formatDisplayDate } from '@/lib/dates';
import { workflowContextLabel } from '@/lib/workflow-context-label';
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

type LorryReceipt = {
    id: string;
    lr_number: string;
    lr_date: string | null;
    workflow_context: string;
    trip_id?: string | null;
    trip_sequence_no?: number | null;
    trip_pickup_code?: string | null;
    trip_drop_code?: string | null;
    status: string;
    status_label?: string | null;
    from_text: string | null;
    to_text: string | null;
    from_station_name: string | null;
    to_station_name: string | null;
    consignor_name: string | null;
    consignee_name: string | null;
    billing_customer_name?: string | null;
    vehicle_registration?: string | null;
    driver_name?: string | null;
    intended_payee_type?: string | null;
    intended_payee_party_name?: string | null;
    goods_value: string | null;
    external_gr_number?: string | null;
    client_invoice_number?: string | null;
    reference_by?: string | null;
    reference_by_party_name?: string | null;
    freight_total: string;
    additional_charges_total: string;
    cancellation_remark: string | null;
    delivered_at?: string | null;
    cancelled_at?: string | null;
    goods: Array<{
        id: string;
        goods_type_name?: string | null;
        goods_description: string | null;
        goods_label?: string | null;
        package_count: string | null;
        actual_weight: string | null;
        charged_weight: string | null;
        freight_rate_type: string;
        freight_rate: string;
        freight_amount: string;
        goods_value: string | null;
    }>;
    eway_bills: Array<{
        id: string;
        ewb_number: string;
        ewb_date: string | null;
        valid_until: string | null;
    }>;
    additional_charges: Array<{
        id: string;
        description: string;
        amount: string;
    }>;
};

type PrimaryOperation = {
    label: string;
    url: string;
    kind: string;
    expenses_url?: string;
    change_status_url?: string;
    next_status?: string | null;
    default_starting_odometer?: string | null;
    invoice_create_url?: string | null;
    invoice_show_url?: string | null;
    invoice_number?: string | null;
};

type Props = {
    lorryReceipt: LorryReceipt;
    permissions: {
        can_edit: boolean;
        can_cancel: boolean;
        can_delete: boolean;
        can_view_freight?: boolean;
    };
    primaryOperation?: PrimaryOperation | null;
    linkedTrip?: {
        id: string;
        status: string;
        trip_type?: string;
        driver_party_id?: string | null;
        driver_name?: string | null;
        is_substitute_driver?: boolean;
        start_at?: string | null;
        expected_end_at?: string | null;
        planned_starting_odometer?: string | null;
        expected_distance?: string | null;
        planned_diesel_liters?: string | null;
        diesel_rate_per_liter?: string | null;
        diesel_budget?: string | null;
        planned_mileage_km_per_liter?: string | null;
        planned_driver_advance?: string | null;
        planning_notes?: string | null;
        route_legs?: Array<{
            id: string;
            sequence_no: number;
            from_station_name: string | null;
            to_station_name: string | null;
            consignor_name: string | null;
            consignee_name: string | null;
            is_return_leg: boolean;
            is_empty_leg: boolean;
            goods_type_name: string | null;
            goods_description: string | null;
            actual_weight: string | null;
            charged_weight: string | null;
            freight_amount: string | null;
            distance_km: string | null;
        }>;
        sibling_bilties?: Array<{
            id: string;
            lr_number: string;
            lr_date: string | null;
            status: string;
            status_label: string;
            trip_sequence_no: number | null;
            trip_pickup_code: string | null;
            trip_drop_code: string | null;
            from_station_name: string | null;
            to_station_name: string | null;
            consignor_name: string | null;
            consignee_name: string | null;
            actual_weight: string;
            charged_weight: string;
            freight_total: string | null;
            show_url: string;
            print_url: string;
        }>;
        show_url: string;
        expenses_url?: string;
        multi_point_url?: string;
    } | null;
    linkedLorryHire?: {
        id: string;
        hire_number: string;
        show_url: string;
        edit_url?: string | null;
    } | null;
    urls: {
        index: string;
        edit: string;
        cancel: string;
        destroy: string;
        print: string;
        documents?: string;
    };
    documentDrawer?: Omit<DocumentDrawerProps, 'open' | 'onOpenChange'> | null;
};

function parseAmount(value: string | null | undefined): number | null {
    if (value == null || value === '' || value === '—') {
        return null;
    }

    const normalized = String(value).replace(/[₹,\s]/g, '');
    const parsed = Number(normalized);

    return Number.isFinite(parsed) ? parsed : null;
}

function formatTotal(freight: string, additional: string): string {
    const freightAmount = parseAmount(freight);
    const additionalAmount = parseAmount(additional);

    if (freightAmount === null && additionalAmount === null) {
        return '—';
    }

    return formatAmount((freightAmount ?? 0) + (additionalAmount ?? 0));
}

export default function LorryReceiptShow({
    lorryReceipt,
    permissions,
    primaryOperation = null,
    linkedTrip = null,
    linkedLorryHire = null,
    urls,
    documentDrawer = null,
}: Props) {
    const { flash, errors } = usePage<{
        flash?: { success?: string | null };
        errors?: Record<string, string>;
    }>().props;
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [deleteRemark, setDeleteRemark] = useState('');
    const [docsOpen, setDocsOpen] = useState(false);
    const [statusModalOpen, setStatusModalOpen] = useState(false);
    const [statusRemark, setStatusRemark] = useState('');
    const [startingOdometer, setStartingOdometer] = useState('');
    const [endingOdometer, setEndingOdometer] = useState('');
    const isPending = lorryReceipt.status === 'pending';
    const mayViewFreight = permissions.can_view_freight !== false;

    const fromLabel =
        lorryReceipt.from_station_name || lorryReceipt.from_text || '—';
    const toLabel = lorryReceipt.to_station_name || lorryReceipt.to_text || '—';

    const freightGrandTotal = useMemo(
        () =>
            formatTotal(
                lorryReceipt.freight_total,
                lorryReceipt.additional_charges_total,
            ),
        [lorryReceipt.freight_total, lorryReceipt.additional_charges_total],
    );

    const tripManageUrl = linkedTrip
        ? (linkedTrip.expenses_url ?? `${linkedTrip.show_url}#expenses`)
        : null;

    return (
        <>
            <Head title={`Bilty ${lorryReceipt.lr_number}`} />
            <FbDetailPage title={`Bilty ${lorryReceipt.lr_number}`}>
                {lorryReceipt.status === 'cancelled' ? (
                    <div
                        className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
                        role="alert"
                    >
                        <strong>Cancelled bilty</strong>
                        <div className="text-xs">
                            {lorryReceipt.cancellation_remark ??
                                'This consignment note cannot be modified.'}
                        </div>
                    </div>
                ) : null}

                {flash?.success ? (
                    <p
                        role="status"
                        className="mb-3 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm"
                    >
                        {flash.success}
                    </p>
                ) : null}

                <FbDetailLayout
                    main={
                        <>
                            <FbDetailCard
                                title={`Bilty Information (${lorryReceipt.lr_number})`}
                                badges={
                                    <WorkspaceStatusBadge
                                        status={lorryReceipt.status}
                                    />
                                }
                                actions={
                                    <>
                                        <AppIconAction
                                            icon={ArrowLeft}
                                            label="Back to list"
                                            href={urls.index}
                                            variant="outline"
                                            size="sm"
                                        />
                                        <AppIconAction
                                            icon={Printer}
                                            label="Print bilty"
                                            href={urls.print}
                                            variant="secondary"
                                            size="sm"
                                        />
                                        {permissions.can_edit && isPending ? (
                                            <AppIconAction
                                                icon={Pencil}
                                                label="Edit bilty"
                                                href={urls.edit}
                                                variant="warning"
                                                size="sm"
                                            />
                                        ) : null}
                                        {primaryOperation?.kind ===
                                            'manage_expenses' &&
                                        primaryOperation.change_status_url &&
                                        primaryOperation.next_status ? (
                                            <AppIconAction
                                                icon={ArrowRightLeft}
                                                label="Change Status"
                                                onClick={() => {
                                                    setStatusRemark('');
                                                    setStartingOdometer(
                                                        primaryOperation.default_starting_odometer ??
                                                            linkedTrip?.planned_starting_odometer ??
                                                            '',
                                                    );
                                                    setEndingOdometer('');
                                                    setStatusModalOpen(true);
                                                }}
                                                variant="primary"
                                                size="sm"
                                            />
                                        ) : null}
                                        {(primaryOperation?.expenses_url ||
                                            tripManageUrl) &&
                                        (primaryOperation?.kind ===
                                            'manage_expenses' ||
                                            linkedTrip) ? (
                                            <AppIconAction
                                                icon={Wallet}
                                                label="Manage Expenses"
                                                href={
                                                    primaryOperation?.expenses_url ??
                                                    tripManageUrl!
                                                }
                                                variant="default"
                                                size="sm"
                                            />
                                        ) : null}
                                        {primaryOperation?.invoice_create_url ? (
                                            <AppIconAction
                                                icon={Receipt}
                                                label="Create Invoice"
                                                href={
                                                    primaryOperation.invoice_create_url
                                                }
                                                variant="primary"
                                                size="sm"
                                            />
                                        ) : null}
                                        {primaryOperation?.invoice_show_url ? (
                                            <AppIconAction
                                                icon={Receipt}
                                                label={
                                                    primaryOperation.invoice_number
                                                        ? `View Invoice ${primaryOperation.invoice_number}`
                                                        : 'View Invoice'
                                                }
                                                href={
                                                    primaryOperation.invoice_show_url
                                                }
                                                variant="primary"
                                                size="sm"
                                            />
                                        ) : null}
                                        {primaryOperation?.kind ===
                                            'create_lorry_hire' ||
                                        primaryOperation?.kind ===
                                            'view_lorry_hire' ? (
                                            <AppIconAction
                                                icon={Truck}
                                                label={primaryOperation.label}
                                                href={primaryOperation.url}
                                                variant="default"
                                                size="sm"
                                            />
                                        ) : null}
                                        {linkedLorryHire &&
                                        primaryOperation?.kind !==
                                            'view_lorry_hire' ? (
                                            <AppIconAction
                                                icon={Truck}
                                                label={`View Lorry Hire ${linkedLorryHire.hire_number}`}
                                                href={linkedLorryHire.show_url}
                                                variant="default"
                                                size="sm"
                                            />
                                        ) : null}
                                        {linkedLorryHire?.edit_url ? (
                                            <AppIconAction
                                                icon={Pencil}
                                                label={`Edit Lorry Hire ${linkedLorryHire.hire_number}`}
                                                href={linkedLorryHire.edit_url}
                                                variant="outline"
                                                size="sm"
                                            />
                                        ) : null}
                                        {permissions.can_delete && isPending ? (
                                            <AppIconAction
                                                icon={Trash2}
                                                label="Delete pending bilty"
                                                onClick={() =>
                                                    setConfirmDelete(true)
                                                }
                                                variant="destructive"
                                                size="sm"
                                            />
                                        ) : null}
                                        {documentDrawer ? (
                                            <AppIconAction
                                                icon={FolderOpen}
                                                label="POD & supporting documents"
                                                onClick={() =>
                                                    setDocsOpen(true)
                                                }
                                                variant="info"
                                                size="sm"
                                            />
                                        ) : urls.documents ? (
                                            <AppIconAction
                                                icon={FolderOpen}
                                                label="Documents"
                                                href={urls.documents}
                                                variant="info"
                                                size="sm"
                                            />
                                        ) : null}
                                    </>
                                }
                            >
                                <FbInfoGrid>
                                    <FbInfoItem
                                        label="Bilty No."
                                        value={lorryReceipt.lr_number}
                                        accent
                                    />
                                    <FbInfoItem
                                        label="GR Date"
                                        value={formatDisplayDate(
                                            lorryReceipt.lr_date,
                                        )}
                                    />
                                    <FbInfoItem
                                        label="Service"
                                        value={workflowContextLabel(
                                            lorryReceipt.workflow_context,
                                        )}
                                    />
                                    <FbInfoItem
                                        label="Status"
                                        value={
                                            lorryReceipt.status_label ??
                                            lorryReceipt.status.replaceAll(
                                                '_',
                                                ' ',
                                            )
                                        }
                                    />
                                    {lorryReceipt.vehicle_registration ? (
                                        <FbInfoItem
                                            label="Truck No."
                                            value={
                                                lorryReceipt.vehicle_registration
                                            }
                                        />
                                    ) : null}
                                    {lorryReceipt.driver_name ||
                                    linkedTrip?.driver_name ? (
                                        <FbInfoItem
                                            label="Driver"
                                            value={
                                                linkedTrip?.is_substitute_driver &&
                                                linkedTrip?.driver_name
                                                    ? `${linkedTrip.driver_name} (Substitute)`
                                                    : (lorryReceipt.driver_name ??
                                                      linkedTrip?.driver_name ??
                                                      '—')
                                            }
                                        />
                                    ) : null}
                                    {lorryReceipt.workflow_context ===
                                        'broker' &&
                                    lorryReceipt.intended_payee_type ? (
                                        <FbInfoItem
                                            label="Pay To"
                                            value={`${lorryReceipt.intended_payee_type === 'owner' ? 'Truck Owner' : 'Agency'}${lorryReceipt.intended_payee_party_name ? ` — ${lorryReceipt.intended_payee_party_name}` : ''}`}
                                        />
                                    ) : null}
                                    <FbInfoItem
                                        label="Loading"
                                        value={fromLabel}
                                        accent
                                    />
                                    <FbInfoItem
                                        label="Unloading"
                                        value={toLabel}
                                        accent
                                    />
                                    <FbInfoItem
                                        label="Consignor"
                                        value={lorryReceipt.consignor_name}
                                    />
                                    <FbInfoItem
                                        label="Consignee"
                                        value={lorryReceipt.consignee_name}
                                    />
                                    <FbInfoItem
                                        label="Goods value"
                                        value={formatAmount(
                                            lorryReceipt.goods_value,
                                        )}
                                    />
                                    <FbInfoItem
                                        label="GR Number"
                                        value={
                                            lorryReceipt.external_gr_number ??
                                            '—'
                                        }
                                    />
                                    <FbInfoItem
                                        label="Invoice Number"
                                        value={
                                            lorryReceipt.client_invoice_number ??
                                            '—'
                                        }
                                    />
                                    <FbInfoItem
                                        label="Reference By"
                                        value={
                                            lorryReceipt.reference_by_party_name ??
                                            lorryReceipt.reference_by ??
                                            '—'
                                        }
                                    />
                                    <FbInfoItem
                                        label="Freight total"
                                        value={formatAmount(
                                            lorryReceipt.freight_total,
                                        )}
                                    />
                                    <FbInfoItem
                                        label="Additional charges"
                                        value={formatAmount(
                                            lorryReceipt.additional_charges_total,
                                        )}
                                    />
                                </FbInfoGrid>
                            </FbDetailCard>

                            {linkedTrip ? (
                                <FbDetailCard
                                    title="OwnFleet Trip Planning & Operations"
                                    actions={
                                        <div className="flex flex-wrap gap-2">
                                            {linkedTrip.multi_point_url ? (
                                                <Button
                                                    asChild
                                                    variant="outline"
                                                    size="sm"
                                                >
                                                    <Link
                                                        href={
                                                            linkedTrip.multi_point_url
                                                        }
                                                    >
                                                        Multi-Point
                                                    </Link>
                                                </Button>
                                            ) : null}
                                            {tripManageUrl ? (
                                                <Button asChild size="sm">
                                                    <Link href={tripManageUrl}>
                                                        Manage Expenses
                                                    </Link>
                                                </Button>
                                            ) : null}
                                        </div>
                                    }
                                >
                                    <FbInfoGrid>
                                        <FbInfoItem
                                            label="Trip Type"
                                            value={
                                                linkedTrip.trip_type ===
                                                'round_trip'
                                                    ? 'Round Trip'
                                                    : linkedTrip.trip_type ===
                                                        'multi_point'
                                                      ? 'Multi-Point'
                                                      : 'One Way'
                                            }
                                        />
                                        {lorryReceipt.trip_pickup_code &&
                                        lorryReceipt.trip_drop_code ? (
                                            <FbInfoItem
                                                label="Trip Allocation"
                                                value={`${lorryReceipt.trip_pickup_code} → ${lorryReceipt.trip_drop_code}`}
                                            />
                                        ) : null}
                                        <FbInfoItem
                                            label="Start Date"
                                            value={
                                                linkedTrip.start_at
                                                    ? linkedTrip.start_at.replace(
                                                          'T',
                                                          ' ',
                                                      )
                                                    : '—'
                                            }
                                        />
                                        <FbInfoItem
                                            label="Expected End"
                                            value={
                                                linkedTrip.expected_end_at
                                                    ? linkedTrip.expected_end_at.replace(
                                                          'T',
                                                          ' ',
                                                      )
                                                    : '—'
                                            }
                                        />
                                        <FbInfoItem
                                            label="Starting Odometer"
                                            value={
                                                linkedTrip.planned_starting_odometer
                                                    ? `${linkedTrip.planned_starting_odometer} KM`
                                                    : '—'
                                            }
                                        />
                                        <FbInfoItem
                                            label="Expected Distance"
                                            value={
                                                linkedTrip.expected_distance
                                                    ? `${linkedTrip.expected_distance} KM`
                                                    : '—'
                                            }
                                        />
                                        <FbInfoItem
                                            label="Planned Fuel Qty"
                                            value={
                                                linkedTrip.planned_diesel_liters
                                                    ? `${formatQuantity(linkedTrip.planned_diesel_liters)} LTR`
                                                    : '—'
                                            }
                                        />
                                        <FbInfoItem
                                            label="Expected Efficiency"
                                            value={
                                                linkedTrip.planned_mileage_km_per_liter
                                                    ? `${linkedTrip.planned_mileage_km_per_liter} KM/LTR`
                                                    : '—'
                                            }
                                        />
                                        {mayViewFreight ? (
                                            <>
                                                <FbInfoItem
                                                    label="Diesel Budget"
                                                    value={formatAmount(
                                                        linkedTrip.diesel_budget,
                                                    )}
                                                />
                                                <FbInfoItem
                                                    label="Planned Driver Advance"
                                                    value={formatAmount(
                                                        linkedTrip.planned_driver_advance,
                                                    )}
                                                />
                                            </>
                                        ) : null}
                                        {linkedTrip.planning_notes ? (
                                            <FbInfoItem
                                                label="Planning Notes"
                                                value={
                                                    linkedTrip.planning_notes
                                                }
                                            />
                                        ) : null}
                                    </FbInfoGrid>
                                </FbDetailCard>
                            ) : null}

                            {linkedTrip?.route_legs &&
                            linkedTrip.route_legs.length > 0 ? (
                                <FbCompactTable
                                    title="Round Trip Route Legs"
                                    count={linkedTrip.route_legs.length}
                                    headers={[
                                        'Leg',
                                        'Route',
                                        'Cargo / Status',
                                        'Weight (act. / chg.)',
                                        ...(mayViewFreight ? ['Freight'] : []),
                                    ]}
                                    empty="No route legs recorded."
                                >
                                    {linkedTrip.route_legs.map((leg) => (
                                        <tr
                                            key={leg.id}
                                            className="border-t border-slate-100"
                                        >
                                            <td className="px-2.5 py-2 font-medium whitespace-nowrap">
                                                #{leg.sequence_no}{' '}
                                                {leg.is_empty_leg
                                                    ? 'Empty'
                                                    : leg.is_return_leg
                                                      ? 'Return'
                                                      : 'Outward'}
                                            </td>
                                            <td className="px-2.5 py-2">
                                                {leg.from_station_name ?? '—'} →{' '}
                                                {leg.to_station_name ?? '—'}
                                            </td>
                                            <td className="px-2.5 py-2">
                                                {leg.is_empty_leg
                                                    ? 'Empty deadhead'
                                                    : leg.goods_description ||
                                                      leg.goods_type_name ||
                                                      'Loaded'}
                                            </td>
                                            <td className="px-2.5 py-2 whitespace-nowrap">
                                                {leg.is_empty_leg
                                                    ? '0.000 MT'
                                                    : `${formatKgAsMt(leg.actual_weight)} / ${formatKgAsMt(leg.charged_weight)}`}
                                            </td>
                                            {mayViewFreight ? (
                                                <td className="px-2.5 py-2 text-right font-medium whitespace-nowrap tabular-nums">
                                                    {formatAmount(
                                                        leg.freight_amount,
                                                    )}
                                                </td>
                                            ) : null}
                                        </tr>
                                    ))}
                                </FbCompactTable>
                            ) : null}

                            {linkedTrip?.sibling_bilties &&
                            linkedTrip.sibling_bilties.length > 1 ? (
                                <FbCompactTable
                                    title="Connected Trip Bilties"
                                    count={linkedTrip.sibling_bilties.length}
                                    headers={[
                                        'Bilty No.',
                                        'Allocation',
                                        'Route',
                                        'Weight (chg.)',
                                        ...(mayViewFreight ? ['Freight'] : []),
                                        'Status',
                                    ]}
                                    empty="No sibling bilties."
                                >
                                    {linkedTrip.sibling_bilties.map((sib) => (
                                        <tr
                                            key={sib.id}
                                            className="border-t border-slate-100"
                                        >
                                            <td className="px-2.5 py-2 font-medium whitespace-nowrap">
                                                <Link
                                                    href={sib.show_url}
                                                    className="text-[#2D8CFF] hover:underline"
                                                >
                                                    {sib.lr_number}
                                                </Link>
                                                {sib.id === lorryReceipt.id ? (
                                                    <span className="ml-1.5 text-xs text-slate-500">
                                                        (current)
                                                    </span>
                                                ) : null}
                                            </td>
                                            <td className="px-2.5 py-2 whitespace-nowrap">
                                                {sib.trip_pickup_code &&
                                                sib.trip_drop_code
                                                    ? `${sib.trip_pickup_code} → ${sib.trip_drop_code}`
                                                    : '—'}
                                            </td>
                                            <td className="px-2.5 py-2">
                                                {sib.from_station_name ?? '—'} →{' '}
                                                {sib.to_station_name ?? '—'}
                                            </td>
                                            <td className="px-2.5 py-2 whitespace-nowrap tabular-nums">
                                                {formatKgAsMt(
                                                    sib.charged_weight,
                                                )}
                                            </td>
                                            {mayViewFreight ? (
                                                <td className="px-2.5 py-2 text-right font-medium whitespace-nowrap tabular-nums">
                                                    {formatAmount(
                                                        sib.freight_total,
                                                    )}
                                                </td>
                                            ) : null}
                                            <td className="px-2.5 py-2 whitespace-nowrap">
                                                {sib.status_label}
                                            </td>
                                        </tr>
                                    ))}
                                </FbCompactTable>
                            ) : null}

                            <FbCompactTable
                                title="Goods"
                                count={lorryReceipt.goods.length}
                                headers={[
                                    'Description',
                                    'Pkgs',
                                    'Weight (act. / chg.)',
                                    'Rate',
                                    'Freight',
                                ]}
                                empty="No goods lines on this bilty."
                            >
                                {lorryReceipt.goods.map((row) => (
                                    <tr
                                        key={row.id}
                                        className="border-t border-slate-100"
                                    >
                                        <td className="px-2.5 py-2 break-words">
                                            {row.goods_label ||
                                                row.goods_description ||
                                                row.goods_type_name ||
                                                '—'}
                                        </td>
                                        <td className="px-2.5 py-2 whitespace-nowrap">
                                            {row.package_count ?? '—'}
                                        </td>
                                        <td className="px-2.5 py-2 whitespace-nowrap">
                                            {formatKgAsMt(row.actual_weight)} /{' '}
                                            {formatKgAsMt(row.charged_weight)}
                                        </td>
                                        <td className="px-2.5 py-2">
                                            {row.freight_rate_type.replaceAll(
                                                '_',
                                                ' ',
                                            )}{' '}
                                            @ {formatAmount(row.freight_rate)}
                                        </td>
                                        <td className="px-2.5 py-2 text-right font-medium whitespace-nowrap tabular-nums">
                                            {formatAmount(row.freight_amount)}
                                        </td>
                                    </tr>
                                ))}
                            </FbCompactTable>

                            <div className="grid gap-3 md:grid-cols-2">
                                <FbDetailCard title="E-way bills">
                                    {lorryReceipt.eway_bills.length === 0 ? (
                                        <p className="px-4 py-3 text-sm text-slate-500">
                                            None recorded.
                                        </p>
                                    ) : (
                                        <ul className="divide-y divide-slate-100 text-sm">
                                            {lorryReceipt.eway_bills.map(
                                                (bill) => (
                                                    <li
                                                        key={bill.id}
                                                        className="flex flex-col gap-0.5 px-4 py-2.5"
                                                    >
                                                        <span className="font-medium text-slate-800">
                                                            {bill.ewb_number}
                                                        </span>
                                                        <span className="text-xs text-slate-500">
                                                            Issued{' '}
                                                            {formatDisplayDate(
                                                                bill.ewb_date,
                                                            )}{' '}
                                                            · Valid until{' '}
                                                            {formatDisplayDate(
                                                                bill.valid_until,
                                                            )}
                                                        </span>
                                                    </li>
                                                ),
                                            )}
                                        </ul>
                                    )}
                                </FbDetailCard>

                                <FbDetailCard title="Additional charges">
                                    {lorryReceipt.additional_charges.length ===
                                    0 ? (
                                        <p className="px-4 py-3 text-sm text-slate-500">
                                            None recorded.
                                        </p>
                                    ) : (
                                        <ul className="divide-y divide-slate-100 text-sm">
                                            {lorryReceipt.additional_charges.map(
                                                (charge) => (
                                                    <li
                                                        key={charge.id}
                                                        className="flex items-center justify-between gap-3 px-4 py-2.5"
                                                    >
                                                        <span>
                                                            {charge.description}
                                                        </span>
                                                        <span className="font-medium tabular-nums">
                                                            {formatAmount(
                                                                charge.amount,
                                                            )}
                                                        </span>
                                                    </li>
                                                ),
                                            )}
                                        </ul>
                                    )}
                                </FbDetailCard>
                            </div>

                            {documentDrawer ? (
                                <FbDetailCard
                                    title={documentDrawer.title}
                                    actions={
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            size="sm"
                                            onClick={() => setDocsOpen(true)}
                                        >
                                            <FileText
                                                className="mr-2 size-4"
                                                aria-hidden
                                            />
                                            Upload POD / documents
                                        </Button>
                                    }
                                >
                                    <div className="space-y-3 px-4 py-3">
                                        <p className="text-sm text-slate-600">
                                            Upload the POD separately from
                                            supporting documents. Supporting
                                            files never count as POD.
                                        </p>
                                        <DocumentSectionList
                                            sections={documentDrawer.sections}
                                            attachments={
                                                documentDrawer.attachments
                                            }
                                        />
                                    </div>
                                </FbDetailCard>
                            ) : null}

                            {permissions.can_cancel &&
                            lorryReceipt.status !== 'cancelled' &&
                            lorryReceipt.status !== 'delivered' &&
                            lorryReceipt.status !== 'invoiced' ? (
                                <FbDetailCard title="Cancel bilty">
                                    <Form
                                        action={urls.cancel}
                                        method="post"
                                        className="grid max-w-xl gap-3 px-4 py-3"
                                    >
                                        {({ processing }) => (
                                            <>
                                                <div className="space-y-2">
                                                    <Label htmlFor="remark">
                                                        Remark
                                                    </Label>
                                                    <Input
                                                        id="remark"
                                                        name="remark"
                                                        required
                                                    />
                                                    {errors?.remark ? (
                                                        <p className="text-sm text-destructive">
                                                            {errors.remark}
                                                        </p>
                                                    ) : null}
                                                </div>
                                                <Button
                                                    type="submit"
                                                    variant="destructive"
                                                    disabled={processing}
                                                >
                                                    Cancel lorry receipt
                                                </Button>
                                            </>
                                        )}
                                    </Form>
                                </FbDetailCard>
                            ) : null}

                            {permissions.can_delete && isPending ? (
                                <FbDetailCard title="Delete bilty">
                                    <div className="space-y-3 px-4 py-3">
                                        <Button
                                            type="button"
                                            variant="destructive"
                                            onClick={() =>
                                                setConfirmDelete(
                                                    (value) => !value,
                                                )
                                            }
                                        >
                                            {confirmDelete
                                                ? 'Hide delete form'
                                                : 'Delete pending bilty'}
                                        </Button>
                                        {confirmDelete ? (
                                            <Form
                                                action={urls.destroy}
                                                method="delete"
                                                className="space-y-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4"
                                            >
                                                {({ processing }) => (
                                                    <>
                                                        <p className="text-sm">
                                                            Soft-delete this
                                                            pending bilty? This
                                                            cannot be undone
                                                            from the UI.
                                                        </p>
                                                        <div className="space-y-1">
                                                            <Label
                                                                htmlFor="delete-remark"
                                                                required
                                                            >
                                                                Deletion remark
                                                            </Label>
                                                            <Input
                                                                id="delete-remark"
                                                                name="remark"
                                                                value={
                                                                    deleteRemark
                                                                }
                                                                onChange={(e) =>
                                                                    setDeleteRemark(
                                                                        e.target
                                                                            .value,
                                                                    )
                                                                }
                                                                required
                                                                minLength={3}
                                                                placeholder="Reason for deletion"
                                                            />
                                                        </div>
                                                        <div className="flex gap-2">
                                                            <Button
                                                                type="button"
                                                                variant="secondary"
                                                                onClick={() => {
                                                                    setConfirmDelete(
                                                                        false,
                                                                    );
                                                                    setDeleteRemark(
                                                                        '',
                                                                    );
                                                                }}
                                                            >
                                                                Keep
                                                            </Button>
                                                            <Button
                                                                type="submit"
                                                                variant="destructive"
                                                                disabled={
                                                                    processing ||
                                                                    deleteRemark.trim()
                                                                        .length <
                                                                        3
                                                                }
                                                            >
                                                                Confirm delete
                                                            </Button>
                                                        </div>
                                                        {errors?.delete ? (
                                                            <p className="text-sm text-destructive">
                                                                {errors.delete}
                                                            </p>
                                                        ) : null}
                                                    </>
                                                )}
                                            </Form>
                                        ) : null}
                                    </div>
                                </FbDetailCard>
                            ) : null}
                        </>
                    }
                    side={
                        <>
                            <FbLrFinancialSummary
                                billingCustomerName={
                                    lorryReceipt.billing_customer_name
                                }
                                customerFreight={formatAmount(
                                    lorryReceipt.freight_total,
                                )}
                                additionalCharges={formatAmount(
                                    lorryReceipt.additional_charges_total,
                                )}
                                totalBillable={freightGrandTotal}
                                goodsValue={formatAmount(
                                    lorryReceipt.goods_value,
                                )}
                                hirePending={
                                    lorryReceipt.workflow_context ===
                                        'broker' && linkedLorryHire === null
                                }
                                showTransporterSection={
                                    lorryReceipt.workflow_context === 'broker'
                                }
                                transporterSummary={
                                    linkedLorryHire ? (
                                        <Link
                                            href={linkedLorryHire.show_url}
                                            className="font-medium text-[#2A6FDB] underline"
                                        >
                                            Lorry Hire{' '}
                                            {linkedLorryHire.hire_number}
                                        </Link>
                                    ) : undefined
                                }
                            />
                            <FbDetailCard title="Record Info">
                                <FbInfoGrid>
                                    <FbInfoItem
                                        label="Bilty No."
                                        value={lorryReceipt.lr_number}
                                    />
                                    <FbInfoItem
                                        label="GR Date"
                                        value={formatDisplayDate(
                                            lorryReceipt.lr_date,
                                        )}
                                    />
                                    <FbInfoItem
                                        label="Service"
                                        value={workflowContextLabel(
                                            lorryReceipt.workflow_context,
                                        )}
                                    />
                                    <FbInfoItem
                                        label="Status"
                                        value={
                                            lorryReceipt.status_label ??
                                            lorryReceipt.status.replaceAll(
                                                '_',
                                                ' ',
                                            )
                                        }
                                    />
                                    {linkedTrip ? (
                                        <>
                                            <FbInfoItem
                                                label="Linked trip"
                                                value={
                                                    <Link
                                                        href={tripManageUrl!}
                                                        className="text-[#2A6FDB] capitalize underline"
                                                    >
                                                        {linkedTrip.status.replaceAll(
                                                            '_',
                                                            ' ',
                                                        )}
                                                    </Link>
                                                }
                                            />
                                            {linkedTrip.driver_name ? (
                                                <FbInfoItem
                                                    label="Trip driver"
                                                    value={
                                                        linkedTrip.is_substitute_driver
                                                            ? `${linkedTrip.driver_name} (Substitute)`
                                                            : linkedTrip.driver_name
                                                    }
                                                />
                                            ) : null}
                                        </>
                                    ) : null}
                                    {linkedLorryHire ? (
                                        <FbInfoItem
                                            label="Linked hire"
                                            value={
                                                <Link
                                                    href={
                                                        linkedLorryHire.show_url
                                                    }
                                                    className="text-[#2A6FDB] underline"
                                                >
                                                    {
                                                        linkedLorryHire.hire_number
                                                    }
                                                </Link>
                                            }
                                        />
                                    ) : null}
                                    {lorryReceipt.delivered_at ? (
                                        <FbInfoItem
                                            label="Delivered"
                                            value={formatDisplayDate(
                                                lorryReceipt.delivered_at,
                                            )}
                                        />
                                    ) : null}
                                    {lorryReceipt.cancelled_at ? (
                                        <FbInfoItem
                                            label="Cancelled"
                                            value={formatDisplayDate(
                                                lorryReceipt.cancelled_at,
                                            )}
                                        />
                                    ) : null}
                                </FbInfoGrid>
                            </FbDetailCard>
                        </>
                    }
                />
            </FbDetailPage>
            {documentDrawer ? (
                <DocumentDrawer
                    open={docsOpen}
                    onOpenChange={setDocsOpen}
                    {...documentDrawer}
                />
            ) : null}

            <Dialog open={statusModalOpen} onOpenChange={setStatusModalOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            Change Status →{' '}
                            {primaryOperation?.next_status === 'in_progress'
                                ? 'In Progress'
                                : primaryOperation?.next_status === 'delivered'
                                  ? 'Delivered'
                                  : (primaryOperation?.next_status ?? '')}
                        </DialogTitle>
                        <DialogDescription>
                            Current status: {lorryReceipt.status}. Associated
                            Trip state will update with this change.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-3">
                        {primaryOperation?.next_status === 'in_progress' ? (
                            <div className="space-y-1">
                                <Label htmlFor="show-starting-odo">
                                    Starting odometer
                                </Label>
                                <Input
                                    id="show-starting-odo"
                                    value={startingOdometer}
                                    onChange={(e) =>
                                        setStartingOdometer(e.target.value)
                                    }
                                    inputMode="decimal"
                                />
                            </div>
                        ) : null}
                        {primaryOperation?.next_status === 'delivered' ? (
                            <div className="space-y-1">
                                <Label htmlFor="show-ending-odo">
                                    Ending odometer
                                </Label>
                                <Input
                                    id="show-ending-odo"
                                    value={endingOdometer}
                                    onChange={(e) =>
                                        setEndingOdometer(e.target.value)
                                    }
                                    inputMode="decimal"
                                />
                            </div>
                        ) : null}
                        <div className="space-y-1">
                            <Label htmlFor="show-status-remark">Remark</Label>
                            <Input
                                id="show-status-remark"
                                value={statusRemark}
                                onChange={(e) =>
                                    setStatusRemark(e.target.value)
                                }
                                placeholder="Optional remark"
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setStatusModalOpen(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            onClick={() => {
                                if (
                                    !primaryOperation?.change_status_url ||
                                    !primaryOperation?.next_status
                                ) {
                                    return;
                                }
                                const payload: Record<string, string> = {
                                    status: primaryOperation.next_status,
                                    remark: statusRemark.trim(),
                                };
                                if (
                                    primaryOperation.next_status ===
                                        'in_progress' &&
                                    startingOdometer.trim() !== ''
                                ) {
                                    payload.starting_odometer =
                                        startingOdometer.trim();
                                }
                                if (
                                    primaryOperation.next_status ===
                                        'delivered' &&
                                    endingOdometer.trim() !== ''
                                ) {
                                    payload.ending_odometer =
                                        endingOdometer.trim();
                                }
                                router.post(
                                    primaryOperation.change_status_url,
                                    payload,
                                    {
                                        preserveScroll: true,
                                        onSuccess: () =>
                                            setStatusModalOpen(false),
                                    },
                                );
                            }}
                        >
                            Confirm Status Change
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
