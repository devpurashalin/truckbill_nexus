import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { Calculator, Package, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PortalFlashBanner } from '@/components/admin/portal-feedback';
import {
    ResponsiveDataTable,
    type DataTableColumn,
} from '@/components/data-table';
import { FormConfirmationDialog } from '@/components/form-confirmation/form-confirmation-dialog';
import InputError from '@/components/input-error';
import { PageShell } from '@/components/page-shell';
import { Badge } from '@/components/ui/badge';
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
import { WorkspaceStatusBadge } from '@/components/workspace-status-badge';
import { formatInr } from '@/lib/money';
import { formatPercent } from '@/lib/display-format';

type ModuleOption = { value: string; label: string };
type DiscountTypeOption = { value: string; label: string };

type PromoRow = {
    id: string;
    code: string;
    discount_type: 'percentage' | 'fixed' | 'extra_months';
    discount_value: string;
    extra_months: number;
    applicable_modules: string[];
    starts_on: string;
    ends_on: string | null;
    max_uses: number | null;
    uses_count: number;
    is_active: boolean;
    created_by: string | null;
    update_url: string | null;
    delete_url: string | null;
};

type Props = {
    canManage: boolean;
    promoCodes: PromoRow[];
    modules: ModuleOption[];
    discountTypes: DiscountTypeOption[];
    filters: { search: string; status: string };
    links: {
        index: string;
        store: string | null;
        catalogue: string;
        calculator: string;
    };
};

type ModalTarget = { kind: 'create' } | { kind: 'edit'; row: PromoRow };

export default function SubscriptionPromoCodes({
    canManage,
    promoCodes,
    modules,
    discountTypes,
    filters,
    links,
}: Props) {
    const { flash } = usePage<{ flash?: { success?: string | null } }>().props;
    const [search, setSearch] = useState(filters.search);
    const [status, setStatus] = useState(filters.status);
    const [modalTarget, setModalTarget] = useState<ModalTarget | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<PromoRow | null>(null);

    const moduleLabelMap = useMemo(
        () => new Map(modules.map((m) => [m.value, m.label])),
        [modules],
    );

    const applyFilter = (nextSearch: string, nextStatus: string) => {
        router.get(
            links.index,
            { search: nextSearch || undefined, status: nextStatus },
            { preserveState: true, replace: true },
        );
    };

    const columns = useMemo<DataTableColumn<PromoRow>[]>(
        () => [
            {
                id: 'code',
                header: 'Code',
                priority: 0,
                cell: (row) => (
                    <span className="font-mono font-semibold">{row.code}</span>
                ),
            },
            {
                id: 'discount',
                header: 'Discount',
                priority: 0,
                cell: (row) => {
                    if (row.discount_type === 'percentage') {
                        return `${formatPercent(row.discount_value)} off`;
                    }
                    if (row.discount_type === 'fixed') {
                        return `${formatInr(row.discount_value)} off`;
                    }

                    return `+${row.extra_months} month${row.extra_months === 1 ? '' : 's'}`;
                },
            },
            {
                id: 'modules',
                header: 'Modules',
                priority: 1,
                cell: (row) => (
                    <div className="flex flex-wrap gap-1">
                        {row.applicable_modules.map((mod) => (
                            <Badge key={mod} variant="outline">
                                {moduleLabelMap.get(mod) ?? mod}
                            </Badge>
                        ))}
                    </div>
                ),
            },
            {
                id: 'validity',
                header: 'Validity',
                priority: 2,
                cell: (row) =>
                    row.ends_on
                        ? `${row.starts_on} → ${row.ends_on}`
                        : `From ${row.starts_on}`,
            },
            {
                id: 'usage',
                header: 'Usage',
                priority: 2,
                cell: (row) =>
                    row.max_uses === null
                        ? `${row.uses_count} / ∞`
                        : `${row.uses_count} / ${row.max_uses}`,
            },
            {
                id: 'status',
                header: 'Status',
                priority: 1,
                cell: (row) => (
                    <WorkspaceStatusBadge
                        status={row.is_active ? 'active' : 'inactive'}
                    />
                ),
            },
        ],
        [moduleLabelMap],
    );

    return (
        <>
            <Head title="Subscription Promo Codes" />
            <PageShell
                title="Subscription Promo Codes"
                description="Configure promotional coupon codes with module eligibility, validity windows and atomic usage limits (30% combined monetary discount cap enforced by pricing engine)."
                actions={
                    <div className="flex flex-wrap gap-2">
                        <Button asChild variant="outline" size="sm">
                            <Link href={links.catalogue}>
                                <Package className="size-4" aria-hidden />
                                Catalogue
                            </Link>
                        </Button>
                        <Button asChild variant="outline" size="sm">
                            <Link href={links.calculator}>
                                <Calculator className="size-4" aria-hidden />
                                Calculator
                            </Link>
                        </Button>
                        {canManage && links.store ? (
                            <Button
                                type="button"
                                size="sm"
                                onClick={() =>
                                    setModalTarget({ kind: 'create' })
                                }
                            >
                                <Plus className="size-4" aria-hidden />
                                Add Promo Code
                            </Button>
                        ) : null}
                    </div>
                }
            >
                <PortalFlashBanner message={flash?.success} />

                <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4 shadow-xs">
                    <div className="min-w-56 flex-1 space-y-1.5">
                        <Label htmlFor="promo_search">Search Code</Label>
                        <Input
                            id="promo_search"
                            placeholder="Search by coupon code..."
                            value={search}
                            onChange={(e) => {
                                const next = e.target.value;
                                setSearch(next);
                                applyFilter(next, status);
                            }}
                        />
                    </div>
                    <div className="w-44 space-y-1.5">
                        <Label htmlFor="promo_status">Status</Label>
                        <select
                            id="promo_status"
                            value={status}
                            onChange={(e) => {
                                const next = e.target.value;
                                setStatus(next);
                                applyFilter(search, next);
                            }}
                            className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                        >
                            <option value="all">All</option>
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                        </select>
                    </div>
                </div>

                <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
                    <ResponsiveDataTable
                        caption="Subscription promo codes"
                        columns={columns}
                        rows={promoCodes}
                        rowKey={(row) => row.id}
                        emptyTitle="No promo codes"
                        emptyDescription="Create a promotional discount code to offer eligible percentage, fixed or extra-month benefits."
                        actions={(row) =>
                            canManage && row.update_url && row.delete_url ? (
                                <div className="flex items-center gap-1">
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() =>
                                            setModalTarget({
                                                kind: 'edit',
                                                row,
                                            })
                                        }
                                        aria-label={`Edit ${row.code}`}
                                    >
                                        <Pencil
                                            className="size-4"
                                            aria-hidden
                                        />
                                        Edit
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        className="text-destructive hover:text-destructive"
                                        onClick={() => setDeleteTarget(row)}
                                        aria-label={`Delete ${row.code}`}
                                    >
                                        <Trash2
                                            className="size-4"
                                            aria-hidden
                                        />
                                        Delete
                                    </Button>
                                </div>
                            ) : null
                        }
                    />
                </section>
            </PageShell>

            {modalTarget ? (
                <PromoCodeModal
                    key={
                        modalTarget.kind === 'create'
                            ? 'create-promo'
                            : modalTarget.row.id
                    }
                    target={modalTarget}
                    storeUrl={links.store}
                    modules={modules}
                    discountTypes={discountTypes}
                    onClose={() => setModalTarget(null)}
                />
            ) : null}

            {deleteTarget && deleteTarget.delete_url ? (
                <DeletePromoDialog
                    row={deleteTarget}
                    onClose={() => setDeleteTarget(null)}
                />
            ) : null}
        </>
    );
}

function PromoCodeModal({
    target,
    storeUrl,
    modules,
    discountTypes,
    onClose,
}: {
    target: ModalTarget;
    storeUrl: string | null;
    modules: ModuleOption[];
    discountTypes: DiscountTypeOption[];
    onClose: () => void;
}) {
    const isCreate = target.kind === 'create';
    const today = new Date().toISOString().slice(0, 10);

    const form = useForm({
        code: isCreate ? '' : target.row.code,
        discount_type: isCreate ? 'percentage' : target.row.discount_type,
        discount_value: isCreate ? '10' : target.row.discount_value,
        extra_months: isCreate ? '1' : String(target.row.extra_months || 1),
        applicable_modules: isCreate
            ? modules.map((m) => m.value)
            : target.row.applicable_modules,
        starts_on: isCreate ? today : target.row.starts_on,
        ends_on: isCreate ? '' : (target.row.ends_on ?? ''),
        max_uses: isCreate
            ? ''
            : target.row.max_uses === null
              ? ''
              : String(target.row.max_uses),
        is_active: isCreate ? true : target.row.is_active,
        remark: '',
    });

    const toggleModule = (mod: string) => {
        form.setData(
            'applicable_modules',
            form.data.applicable_modules.includes(mod)
                ? form.data.applicable_modules.filter((m) => m !== mod)
                : [...form.data.applicable_modules, mod],
        );
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        const url = isCreate ? storeUrl : target.row.update_url;
        if (!url) {
            return;
        }
        const options = { preserveScroll: true, onSuccess: onClose };
        if (isCreate) {
            form.post(url, options);
        } else {
            form.put(url, options);
        }
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>
                        {isCreate
                            ? 'Add Promo Code'
                            : `Edit Promo Code ${target.row.code}`}
                    </DialogTitle>
                    <DialogDescription>
                        Existing paid subscriptions and invoices retain their
                        historical price snapshots.
                    </DialogDescription>
                </DialogHeader>

                <form
                    id="promo-code-form"
                    className="grid gap-4"
                    onSubmit={submit}
                >
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <Label htmlFor="promo_code" required>
                                Code
                            </Label>
                            <Input
                                id="promo_code"
                                value={form.data.code}
                                onChange={(e) =>
                                    form.setData(
                                        'code',
                                        e.target.value.toUpperCase(),
                                    )
                                }
                                placeholder="TRUCK10"
                                required
                            />
                            <InputError message={form.errors.code} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="promo_type" required>
                                Discount Type
                            </Label>
                            <select
                                id="promo_type"
                                value={form.data.discount_type}
                                onChange={(e) =>
                                    form.setData(
                                        'discount_type',
                                        e.target
                                            .value as PromoRow['discount_type'],
                                    )
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                            >
                                {discountTypes.map((type) => (
                                    <option key={type.value} value={type.value}>
                                        {type.label}
                                    </option>
                                ))}
                            </select>
                            <InputError message={form.errors.discount_type} />
                        </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        {form.data.discount_type === 'extra_months' ? (
                            <div className="space-y-1.5">
                                <Label htmlFor="promo_extra_months" required>
                                    Extra Months
                                </Label>
                                <Input
                                    id="promo_extra_months"
                                    type="number"
                                    min="1"
                                    max="24"
                                    value={form.data.extra_months}
                                    onChange={(e) =>
                                        form.setData(
                                            'extra_months',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                                <InputError
                                    message={form.errors.extra_months}
                                />
                            </div>
                        ) : (
                            <div className="space-y-1.5">
                                <Label htmlFor="promo_value" required>
                                    {form.data.discount_type === 'percentage'
                                        ? 'Discount (%)'
                                        : 'Discount (₹)'}
                                </Label>
                                <Input
                                    id="promo_value"
                                    type="number"
                                    step="0.01"
                                    min="0.01"
                                    max={
                                        form.data.discount_type === 'percentage'
                                            ? '100'
                                            : undefined
                                    }
                                    value={form.data.discount_value}
                                    onChange={(e) =>
                                        form.setData(
                                            'discount_value',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                                <InputError
                                    message={form.errors.discount_value}
                                />
                            </div>
                        )}
                        <div className="space-y-1.5">
                            <Label htmlFor="promo_max_uses">
                                Max Uses (optional)
                            </Label>
                            <Input
                                id="promo_max_uses"
                                type="number"
                                min="1"
                                value={form.data.max_uses}
                                onChange={(e) =>
                                    form.setData('max_uses', e.target.value)
                                }
                                placeholder="Unlimited"
                            />
                            <InputError message={form.errors.max_uses} />
                        </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <Label htmlFor="promo_starts" required>
                                Starts On
                            </Label>
                            <Input
                                id="promo_starts"
                                type="date"
                                value={form.data.starts_on}
                                onChange={(e) =>
                                    form.setData('starts_on', e.target.value)
                                }
                                required
                            />
                            <InputError message={form.errors.starts_on} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="promo_ends">
                                Ends On (optional)
                            </Label>
                            <Input
                                id="promo_ends"
                                type="date"
                                value={form.data.ends_on}
                                onChange={(e) =>
                                    form.setData('ends_on', e.target.value)
                                }
                            />
                            <InputError message={form.errors.ends_on} />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <Label required>Applicable Modules</Label>
                        <div className="flex flex-wrap gap-3">
                            {modules.map((mod) => (
                                <label
                                    key={mod.value}
                                    className="flex items-center gap-2 text-sm"
                                >
                                    <input
                                        type="checkbox"
                                        checked={form.data.applicable_modules.includes(
                                            mod.value,
                                        )}
                                        onChange={() => toggleModule(mod.value)}
                                        className="size-4 rounded border border-input"
                                    />
                                    {mod.label}
                                </label>
                            ))}
                        </div>
                        <InputError message={form.errors.applicable_modules} />
                    </div>

                    <label className="flex items-center gap-2 text-sm">
                        <input
                            type="checkbox"
                            checked={form.data.is_active}
                            onChange={(e) =>
                                form.setData('is_active', e.target.checked)
                            }
                            className="size-4 rounded border border-input"
                        />
                        Active for new checkouts and quotes
                    </label>

                    {!isCreate ? (
                        <div className="space-y-1.5">
                            <Label htmlFor="promo_remark" required>
                                Edit Remark
                            </Label>
                            <Input
                                id="promo_remark"
                                value={form.data.remark}
                                onChange={(e) =>
                                    form.setData('remark', e.target.value)
                                }
                                placeholder="Reason for promo code modification"
                                required
                            />
                            <InputError message={form.errors.remark} />
                        </div>
                    ) : null}
                </form>

                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        form="promo-code-form"
                        disabled={form.processing}
                    >
                        {isCreate ? 'Create Promo Code' : 'Save Changes'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function DeletePromoDialog({
    row,
    onClose,
}: {
    row: PromoRow;
    onClose: () => void;
}) {
    const [processing, setProcessing] = useState(false);
    const [remarkError, setRemarkError] = useState<string | null>(null);

    const confirmDelete = (submittedRemark?: string) => {
        if (!row.delete_url) {
            return;
        }
        const remark = (submittedRemark ?? '').trim();
        setProcessing(true);
        setRemarkError(null);
        router.delete(row.delete_url, {
            data: { remark },
            preserveScroll: true,
            onSuccess: () => onClose(),
            onError: (errors) => {
                setRemarkError(
                    typeof errors.remark === 'string' ? errors.remark : null,
                );
            },
            onFinish: () => setProcessing(false),
        });
    };

    return (
        <FormConfirmationDialog
            open
            onOpenChange={(open) => !open && onClose()}
            mode="destructive"
            title={`Remove promo code ${row.code}?`}
            description="This soft-deletes the promo code so historical redemptions remain auditable while releasing the code for future campaigns."
            fields={[
                { label: 'Promo Code', value: row.code },
                { label: 'Redemptions', value: String(row.uses_count) },
            ]}
            consequences={[
                'Existing payment intents and invoices retain historical promo details.',
                'Future checkouts will no longer accept this code.',
            ]}
            reason={{
                label: 'Deletion Remark',
                placeholder: 'Reason for removing this promo code',
                error: remarkError ?? undefined,
            }}
            confirmLabel="Remove promo code"
            processing={processing}
            onConfirm={confirmDelete}
        />
    );
}
