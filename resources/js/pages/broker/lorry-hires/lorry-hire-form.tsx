import { Head, Link, router, useForm, useHttp } from '@inertiajs/react';
import { useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { FormConfirmationDialog } from '@/components/form-confirmation/form-confirmation-dialog';
import type {
    ChangeReview,
    FieldReviewSection,
} from '@/components/form-confirmation/types';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    formatAmount,
    formatKgAsMt,
    formatPercent,
    formatQuantity,
    formatRate,
} from '@/lib/display-format';
import { formatDisplayDate } from '@/lib/dates';
import { toneWhenNonZero } from '@/lib/financial-tone';
import type { FinancialTone } from '@/lib/financial-tone';
import { freightRateTypeLabel } from '@/lib/freight-rate-type-options';
import {
    customAmountsTotal,
    hireProfitOrLoss,
    lineTransporterFreight,
    summarizeHireFinancials,
} from '@/lib/lorry-hire-financials';
import { parseNumeric } from '@/lib/operational-weight';
import { CustomAmountsSection } from '@/pages/broker/lorry-hires/components/custom-amounts-section';
import {
    FixedAdjustmentsSection,
    type FixedAdjustmentsDraft,
    emptyFixedAdjustments,
} from '@/pages/broker/lorry-hires/components/fixed-adjustments-section';
import { MemoPodDialog } from '@/components/broker/memo-pod-dialog';
import { HireChargesTable } from '@/pages/broker/lorry-hires/components/hire-charges-table';
import type {
    CustomerFreightLine,
    HireGoodsRow,
    HireLineDraft,
} from '@/pages/broker/lorry-hires/components/hire-charges-table';
import { HireEditMarkDelivered } from '@/pages/broker/lorry-hires/components/hire-edit-mark-delivered';
import { LinkedBiltyContextPanel } from '@/pages/broker/lorry-hires/components/linked-bilty-context-panel';
import {
    LrfActions,
    LrfPage,
    LrfSection,
    LrfSummaryMetrics,
} from '@/pages/branch/lorry-receipts/lr-form-sections';

type RateOption = { value: string; label: string };

type GoodsRow = HireGoodsRow;

type LineDraft = HireLineDraft;

type CustomAmountDraft = {
    id?: string;
    description: string;
    amount: string;
};

type HireFormData = {
    hire_date: string;
    remarks: string;
    edit_remark: string;
    goods_lines: LineDraft[];
    custom_amounts: CustomAmountDraft[];
    fixed_adjustments: FixedAdjustmentsDraft;
};

type RevisionLine = {
    lr_goods_row_id: string;
    rate_type: string;
    rate: string;
    freight_amount: string;
};

type RevisionCustomAmount = {
    id: string | null;
    description: string;
    amount: string;
};

type RevisionSide = {
    hire_date: string | null;
    remarks: string | null;
    lines: RevisionLine[];
    custom_amounts: RevisionCustomAmount[];
    custom_amounts_total: string;
    freight_total: string;
    tds_amount: string;
    net_payable: string;
    outstanding_amount: string;
};

type RevisionPlan = {
    before: RevisionSide;
    after: RevisionSide;
    settled_amount: string;
    reserved_voucher_amount: string;
    tds_locked_reason: string | null;
    changed: boolean;
};

export type EditableHire = {
    id: string;
    hire_number: string;
    hire_date: string | null;
    remarks: string | null;
    goods_lines: Array<{
        lr_goods_row_id: string;
        rate_type: string;
        rate: string;
        freight_amount: string;
    }>;
    custom_amounts: CustomAmountDraft[];
    freight_total: string;
    tds_amount: string;
    net_payable: string;
    outstanding_amount: string;
    balance_due?: string;
    negative_adjusted_amount?: string;
    settled_amount: string;
    reserved_voucher_amount: string;
    tds_locked_reason: string | null;
    has_unloading_adjustment: boolean;
    fixed_adjustments: FixedAdjustmentsDraft;
    adjustments_editable?: boolean;
};

export type LorryHireFormProps = {
    lorryReceipt: {
        id: string;
        lr_number: string | null;
        lr_date: string | null;
        customer_name: string | null;
        consignor_name: string | null;
        consignee_name: string | null;
        vehicle_registration: string | null;
        vehicle_owner_name: string | null;
        loading_station: string | null;
        unloading_station: string | null;
        payee_type?: string | null;
        payee_type_label?: string | null;
    };
    payee: { id: string; name: string } | null;
    payeeBlockedReason: string | null;
    tdsPreview: { applicable_percent: string; explanation: string } | null;
    goodsRows: GoodsRow[];
    rateTypeOptions: RateOption[];
    defaults: { hire_date: string; rate_type: string };
    permissions: {
        can_create_voucher: boolean;
        can_view_customer_freight?: boolean;
    };
    customer_freight?: {
        lines: CustomerFreightLine[];
        total: string;
    } | null;
    hire?: EditableHire;
    operational_delivery?: {
        can_mark_delivered: boolean;
        lorry_receipt_id: string;
    };
    urls: {
        store: string;
        lr_show: string;
        lr_edit: string;
        preview?: string;
        memo_context?: string | null;
        memo_store?: string | null;
    };
};

function dash(value: string | null | undefined): string {
    return value !== null && value !== undefined && value !== '' ? value : '—';
}

function sumKgAsMtLabel(values: Array<string | null>): string {
    const present = values
        .map((value) => parseNumeric(value))
        .filter((value): value is number => value !== null);

    return present.length === 0
        ? '—'
        : formatKgAsMt(present.reduce((sum, v) => sum + v, 0));
}

function sumUnits(values: Array<string | null>): string {
    const present = values
        .map((value) => parseNumeric(value))
        .filter((value): value is number => value !== null);

    return present.length === 0
        ? '—'
        : formatQuantity(present.reduce((sum, v) => sum + v, 0));
}

/** One transporter rate for the summary card; differing goods rates are detailed in the table. */
function transporterRateSummary(lines: LineDraft[]): string {
    const rates = new Set(
        lines.map((line) => `${line.rate_type}|${parseNumeric(line.rate)}`),
    );
    if (rates.size > 1) {
        return 'Multiple rates';
    }

    return formatRate(lines[0]?.rate);
}

function initialLines(
    goodsRows: GoodsRow[],
    defaultRateType: string,
    hire: EditableHire | undefined,
): LineDraft[] {
    return goodsRows.map((row) => {
        const existing = hire?.goods_lines.find(
            (line) => line.lr_goods_row_id === row.id,
        );

        return {
            lr_goods_row_id: row.id,
            rate_type: existing?.rate_type ?? defaultRateType,
            rate: existing?.rate ?? '',
        };
    });
}

function initialCustomAmounts(
    hire: EditableHire | undefined,
): CustomAmountDraft[] {
    return (hire?.custom_amounts ?? []).map((row) => ({
        id: row.id,
        description: row.description,
        amount: row.amount,
    }));
}

/** Server revision plan → highlighted previous / proposed values for the confirmation. */
function revisionChanges(
    plan: RevisionPlan,
    goodsRows: GoodsRow[],
): ChangeReview[] {
    const changes: ChangeReview[] = [];
    const push = (
        label: string,
        previous: string,
        next: string,
        group: string,
    ) => {
        if (previous !== next) {
            changes.push({
                label,
                previous,
                next,
                changeType: 'modified',
                group,
            });
        }
    };

    push(
        'Hire Date',
        formatDisplayDate(plan.before.hire_date),
        formatDisplayDate(plan.after.hire_date),
        'Hire details',
    );
    push(
        'Remarks',
        dash(plan.before.remarks),
        dash(plan.after.remarks),
        'Hire details',
    );

    for (const line of plan.after.lines) {
        const previous = plan.before.lines.find(
            (row) => row.lr_goods_row_id === line.lr_goods_row_id,
        );
        const group =
            goodsRows.find((row) => row.id === line.lr_goods_row_id)?.label ??
            'Goods';
        push(
            'Rate Type',
            previous ? freightRateTypeLabel(previous.rate_type) : '—',
            freightRateTypeLabel(line.rate_type),
            group,
        );
        push(
            'Rate',
            previous ? formatRate(previous.rate) : '—',
            formatRate(line.rate),
            group,
        );
        push(
            'Transporter Freight',
            formatAmount(previous?.freight_amount),
            formatAmount(line.freight_amount),
            group,
        );
    }

    push(
        'Custom Amounts Total',
        formatAmount(plan.before.custom_amounts_total),
        formatAmount(plan.after.custom_amounts_total),
        'Custom Amounts',
    );

    push(
        'Transporter Freight',
        formatAmount(plan.before.freight_total),
        formatAmount(plan.after.freight_total),
        'Financial impact',
    );
    push(
        'TDS',
        formatAmount(plan.before.tds_amount),
        formatAmount(plan.after.tds_amount),
        'Financial impact',
    );
    push(
        'Net Payable',
        formatAmount(plan.before.net_payable),
        formatAmount(plan.after.net_payable),
        'Financial impact',
    );
    push(
        'Outstanding Balance',
        formatAmount(plan.before.outstanding_amount),
        formatAmount(plan.after.outstanding_amount),
        'Financial impact',
    );

    return changes;
}

export default function LorryHireForm({
    mode,
    lorryReceipt,
    payee,
    payeeBlockedReason,
    tdsPreview,
    goodsRows,
    rateTypeOptions,
    defaults,
    permissions,
    customer_freight = null,
    hire,
    operational_delivery,
    urls,
}: LorryHireFormProps & { mode: 'create' | 'edit' }) {
    const isEdit = mode === 'edit' && hire !== undefined;
    const form = useForm<HireFormData>({
        hire_date: hire?.hire_date ?? defaults.hire_date,
        remarks: hire?.remarks ?? '',
        edit_remark: '',
        goods_lines: initialLines(goodsRows, defaults.rate_type, hire),
        custom_amounts: initialCustomAmounts(hire),
        fixed_adjustments: isEdit
            ? { ...hire.fixed_adjustments }
            : emptyFixedAdjustments(),
    });
    const previewRequest = useHttp<Record<string, never>, RevisionPlan>({});
    const submitting = useRef(false);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [plan, setPlan] = useState<RevisionPlan | null>(null);
    const [memoDeliverOpen, setMemoDeliverOpen] = useState(false);

    const calculatedFreights = useMemo(
        () =>
            goodsRows.map((row, index) =>
                lineTransporterFreight(
                    form.data.goods_lines[index].rate_type,
                    form.data.goods_lines[index].rate,
                    row,
                ),
            ),
        [goodsRows, form.data.goods_lines],
    );
    const lineFreights = useMemo(
        () => calculatedFreights,
        [calculatedFreights],
    );
    const customTotal = useMemo(
        () => customAmountsTotal(form.data.custom_amounts),
        [form.data.custom_amounts],
    );
    const lockedTds =
        isEdit && hire.tds_locked_reason !== null
            ? Number(hire.tds_amount)
            : null;
    const financials = useMemo(
        () =>
            summarizeHireFinancials(
                lineFreights,
                tdsPreview?.applicable_percent ?? null,
                lockedTds,
                customTotal,
            ),
        [lineFreights, tdsPreview, lockedTds, customTotal],
    );
    const existingCustom = isEdit ? customAmountsTotal(hire.custom_amounts) : 0;
    const baselineAdjustmentsNet = isEdit
        ? Number(hire.net_payable) -
          Number(hire.freight_total) +
          Number(hire.tds_amount) -
          existingCustom
        : 0;
    const fixedAdjustmentImpact = useMemo(() => {
        if (!isEdit) {
            return 0;
        }
        const cur = form.data.fixed_adjustments;
        const base = hire.fixed_adjustments;
        const parseMoney = (value: string) =>
            value.trim() === '' ? 0 : Number(value);
        return (
            parseMoney(cur.detention) -
            parseMoney(base.detention) +
            (parseMoney(cur.deviation) - parseMoney(base.deviation)) -
            (parseMoney(cur.misc_expense) - parseMoney(base.misc_expense)) -
            (parseMoney(cur.shortage) - parseMoney(base.shortage)) -
            (parseMoney(cur.damage) - parseMoney(base.damage))
        );
    }, [form.data.fixed_adjustments, hire, isEdit]);
    const netPayable =
        financials.netPayable + baselineAdjustmentsNet + fixedAdjustmentImpact;
    const adjustmentsEditable =
        isEdit && (hire.adjustments_editable ?? false) === true;

    const route =
        [lorryReceipt.loading_station, lorryReceipt.unloading_station]
            .filter(Boolean)
            .join(' → ') || '—';
    const goodsLabel = goodsRows.map((row) => row.label).join(', ') || '—';
    const unitsLabel = sumUnits(goodsRows.map((row) => row.package_count));
    const actualWeightLabel = sumKgAsMtLabel(
        goodsRows.map((row) => row.actual_weight),
    );
    const chargedWeightLabel = sumKgAsMtLabel(
        goodsRows.map((row) => row.charged_weight ?? row.actual_weight),
    );
    const tdsPercentLabel = tdsPreview
        ? formatPercent(tdsPreview.applicable_percent)
        : '—';
    const tdsAmountLabel =
        financials.tdsAmount !== null
            ? formatAmount(financials.tdsAmount)
            : '—';
    const visibleCustomerFreight =
        permissions.can_view_customer_freight && customer_freight
            ? customer_freight
            : null;
    const profitOrLoss = visibleCustomerFreight
        ? hireProfitOrLoss(
              visibleCustomerFreight.total,
              netPayable,
              financials.tdsAmount,
          )
        : null;
    const profitTone: FinancialTone =
        profitOrLoss !== null && profitOrLoss < 0 ? 'negative' : 'positive';

    const updateLine = (index: number, patch: Partial<LineDraft>) => {
        form.setData(
            'goods_lines',
            form.data.goods_lines.map((line, i) =>
                i === index ? { ...line, ...patch } : line,
            ),
        );
    };

    const addCustomAmountRow = () => {
        form.setData('custom_amounts', [
            ...form.data.custom_amounts,
            { description: '', amount: '' },
        ]);
    };

    const updateCustomAmount = (
        index: number,
        patch: Partial<CustomAmountDraft>,
    ) => {
        form.setData(
            'custom_amounts',
            form.data.custom_amounts.map((row, i) =>
                i === index ? { ...row, ...patch } : row,
            ),
        );
    };

    const removeCustomAmount = (index: number) => {
        form.setData(
            'custom_amounts',
            form.data.custom_amounts.filter((_, i) => i !== index),
        );
    };

    const deliverBaselineRef = useRef(
        isEdit && hire !== undefined
            ? JSON.stringify({
                  hire_date: hire.hire_date ?? defaults.hire_date,
                  remarks: hire.remarks ?? '',
                  goods_lines: initialLines(
                      goodsRows,
                      defaults.rate_type,
                      hire,
                  ),
                  custom_amounts: initialCustomAmounts(hire),
                  fixed_adjustments: { ...hire.fixed_adjustments },
              })
            : '',
    );

    const payload = (data: HireFormData) => ({
        hire_date: data.hire_date,
        remarks: data.remarks,
        goods_lines: data.goods_lines.map((line) => ({
            lr_goods_row_id: line.lr_goods_row_id,
            rate_type: line.rate_type,
            rate: line.rate,
        })),
        custom_amounts: data.custom_amounts
            .filter(
                (row) =>
                    row.description.trim() !== '' && row.amount.trim() !== '',
            )
            .map((row) => ({
                ...(row.id ? { id: row.id } : {}),
                description: row.description.trim(),
                amount: row.amount,
            })),
        fixed_adjustments:
            isEdit && (hire?.adjustments_editable ?? false)
                ? {
                      detention: data.fixed_adjustments.detention.trim(),
                      deviation: data.fixed_adjustments.deviation.trim(),
                      misc_expense: data.fixed_adjustments.misc_expense.trim(),
                      unloading_weight:
                          data.fixed_adjustments.unloading_weight.trim(),
                      shortage: data.fixed_adjustments.shortage.trim(),
                      damage: data.fixed_adjustments.damage.trim(),
                  }
                : undefined,
    });

    const biltySummarySection = (): FieldReviewSection => ({
        title: 'Bilty summary',
        fields: [
            { label: 'Bilty Number', value: dash(lorryReceipt.lr_number) },
            {
                label: 'Bilty Date',
                value: formatDisplayDate(lorryReceipt.lr_date),
            },
            { label: 'Customer', value: dash(lorryReceipt.customer_name) },
            { label: 'Consignor', value: dash(lorryReceipt.consignor_name) },
            { label: 'Consignee', value: dash(lorryReceipt.consignee_name) },
            {
                label: 'Truck Number',
                value: dash(lorryReceipt.vehicle_registration),
            },
            { label: 'Payee', value: dash(payee?.name) },
            {
                label: 'Payee Type',
                value: dash(lorryReceipt.payee_type_label),
            },
            { label: 'Route', value: route },
        ],
    });

    const createReviewSections = (): FieldReviewSection[] => [
        biltySummarySection(),
        {
            title: 'Hire details',
            layout: 'full',
            fields: [
                {
                    label: 'Hire Date',
                    value: formatDisplayDate(form.data.hire_date),
                },
                ...(form.data.remarks.trim() !== ''
                    ? [{ label: 'Remarks', value: form.data.remarks.trim() }]
                    : []),
            ],
            table: {
                headers: [
                    'Goods',
                    'Charged Weight',
                    ...(visibleCustomerFreight ? ['Customer Freight'] : []),
                    'Rate Type',
                    'Transporter Rate',
                    'Transporter Freight',
                ],
                rows: goodsRows.map((row, index) => {
                    const line = form.data.goods_lines[index];
                    const customerLine = visibleCustomerFreight?.lines.find(
                        (candidate) => candidate.lr_goods_row_id === row.id,
                    );

                    return [
                        row.label,
                        formatKgAsMt(row.charged_weight ?? row.actual_weight),
                        ...(visibleCustomerFreight
                            ? [
                                  formatAmount(
                                      customerLine?.customer_freight_amount,
                                  ),
                              ]
                            : []),
                        freightRateTypeLabel(line.rate_type),
                        formatRate(line.rate),
                        formatAmount(lineFreights[index]),
                    ];
                }),
            },
        },
        ...(form.data.custom_amounts.length > 0
            ? [
                  {
                      title: 'Custom Amounts',
                      table: {
                          headers: ['Particulars', 'Amount (+/−)'],
                          rows: form.data.custom_amounts.map((row) => [
                              row.description.trim() || '—',
                              formatAmount(row.amount),
                          ]),
                      },
                  },
              ]
            : []),
        {
            title: 'Financial summary',
            fields: [
                {
                    label: 'Transporter Freight',
                    value: formatAmount(financials.transporterFreight),
                },
                ...(customTotal !== 0
                    ? [
                          {
                              label: 'Custom Amounts',
                              value: formatAmount(customTotal),
                          },
                      ]
                    : []),
                {
                    label: `Applicable TDS (${tdsPercentLabel})`,
                    value: tdsAmountLabel,
                },
                {
                    label: 'Net Payable',
                    value: formatAmount(financials.netPayable),
                    emphasis: 'total',
                },
                ...(profitOrLoss !== null
                    ? [
                          {
                              label: profitOrLoss < 0 ? 'Loss' : 'Profit',
                              value: formatAmount(Math.abs(profitOrLoss)),
                          },
                      ]
                    : []),
            ],
        },
    ];

    const editSupplementarySections = (
        revision: RevisionPlan,
    ): FieldReviewSection[] => [
        biltySummarySection(),
        {
            title: 'Payments',
            fields: [
                {
                    label: 'Paid / adjusted so far',
                    value: formatAmount(revision.settled_amount),
                },
                {
                    label: 'Reserved in pending vouchers',
                    value: formatAmount(revision.reserved_voucher_amount),
                },
                {
                    label: 'Revised Outstanding Balance',
                    value: formatAmount(revision.after.outstanding_amount),
                    emphasis: 'total',
                },
                ...(revision.tds_locked_reason
                    ? [{ label: 'TDS', value: revision.tds_locked_reason }]
                    : []),
            ],
        },
    ];

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (submitting.current || form.processing || payee === null) {
            return;
        }
        if (!isEdit) {
            setConfirmOpen(true);

            return;
        }
        if (form.data.edit_remark.trim() === '') {
            form.setError(
                'edit_remark',
                'Enter the reason for editing this Lorry Hire.',
            );

            return;
        }
        if (!urls.preview) {
            return;
        }
        form.clearErrors();
        previewRequest.transform(() => payload(form.data));
        void previewRequest.post(urls.preview, {
            onSuccess: (response) => {
                if (!response.changed) {
                    form.setError('goods_lines', 'No changes to save.');

                    return;
                }
                setPlan(response);
                setConfirmOpen(true);
            },
            onError: (errors) => {
                form.setError(
                    errors as Partial<Record<keyof HireFormData, string>>,
                );
            },
        });
    };

    const submitHire = (redirectToVoucher: boolean) => {
        if (submitting.current || form.processing) {
            return;
        }
        submitting.current = true;
        setConfirmOpen(false);
        const options = {
            preserveScroll: true,
            onFinish: () => {
                submitting.current = false;
            },
        };
        if (isEdit) {
            form.transform((data) => ({
                ...payload(data),
                edit_remark: data.edit_remark.trim(),
            }));
            form.put(urls.store, options);

            return;
        }
        form.transform((data) => ({
            ...payload(data),
            redirect_to_voucher: redirectToVoucher,
        }));
        form.post(urls.store, options);
    };

    const lineError = (
        index: number,
        field: 'rate_type' | 'rate' | 'custom_amount',
    ) =>
        (form.errors as Record<string, string | undefined>)[
            `goods_lines.${index}.${field}`
        ];

    const title = isEdit
        ? `Edit Good Hire (Lorry Hire) — ${hire.hire_number}`
        : 'Add New Good Hire (Lorry Hire)';
    const busy = form.processing || previewRequest.processing;

    const deliverSnapshot = useMemo(
        () =>
            JSON.stringify({
                hire_date: form.data.hire_date,
                remarks: form.data.remarks,
                goods_lines: form.data.goods_lines,
                custom_amounts: form.data.custom_amounts,
                fixed_adjustments: form.data.fixed_adjustments,
            }),
        [form.data],
    );

    const saveForDelivery = () => {
        if (!isEdit || hire === undefined) {
            return;
        }
        if (form.data.edit_remark.trim() === '') {
            form.setError(
                'edit_remark',
                'Enter the reason for editing this Lorry Hire before continuing.',
            );

            return;
        }
        form.clearErrors();
        form.transform((data) => ({
            ...payload(data),
            edit_remark: data.edit_remark.trim(),
        }));
        form.put(urls.store, {
            preserveScroll: true,
            onSuccess: () => {
                router.reload({
                    onSuccess: () => setMemoDeliverOpen(true),
                });
            },
        });
    };

    const memoUrls =
        urls.memo_context && urls.memo_store
            ? {
                  memo_context: urls.memo_context,
                  memo_store: urls.memo_store,
              }
            : null;

    return (
        <>
            <Head
                title={
                    lorryReceipt.lr_number
                        ? `${title} · ${lorryReceipt.lr_number}`
                        : title
                }
            />
            <LrfPage
                title={title}
                subtitle={
                    isEdit
                        ? 'Linked bilty is read-only. Update hire charges and optional details below.'
                        : 'Linked bilty is shown for reference. Complete hire charges to continue.'
                }
                backHref={urls.lr_show}
                backLabel={isEdit ? 'Back to Lorry Hire' : 'Back to bilty'}
                actions={
                    isEdit && operational_delivery?.can_mark_delivered ? (
                        <HireEditMarkDelivered
                            canMarkDelivered={
                                operational_delivery.can_mark_delivered
                            }
                            saveInProgress={busy}
                            deliverBaseline={deliverBaselineRef.current}
                            currentPayload={deliverSnapshot}
                            onProceedToMemo={() => setMemoDeliverOpen(true)}
                            onSaveThenDeliver={saveForDelivery}
                        />
                    ) : null
                }
            >
                <LinkedBiltyContextPanel
                    lorryReceipt={lorryReceipt}
                    payeeName={payee?.name ?? null}
                    goodsLabel={goodsLabel}
                    unitsLabel={unitsLabel}
                    actualWeightLabel={actualWeightLabel}
                    chargedWeightLabel={chargedWeightLabel}
                    isEdit={isEdit}
                />

                {payee === null ? (
                    <div
                        className="space-y-3 rounded-md border border-destructive/40 bg-destructive/5 p-4"
                        role="alert"
                    >
                        <p className="text-sm font-medium text-destructive">
                            Lorry Hire cannot be created yet.
                        </p>
                        <p className="text-sm text-foreground">
                            {payeeBlockedReason ??
                                'The Bilty Payee cannot be used for a Lorry Hire.'}
                        </p>
                        <div className="flex flex-wrap gap-2">
                            <Button asChild>
                                <Link href={urls.lr_edit}>Edit Bilty</Link>
                            </Button>
                            <Button asChild variant="outline">
                                <Link href={urls.lr_show}>Cancel</Link>
                            </Button>
                        </div>
                    </div>
                ) : (
                    <form
                        id="lorry-hire-form"
                        className="grid w-full grid-cols-1 gap-3"
                        onSubmit={handleSubmit}
                        noValidate={isEdit}
                    >
                        <div data-testid="lorry-hire-section-hire-charges">
                            <LrfSection
                                step={1}
                                title="Hire Charges"
                                tone="goods"
                            >
                                <div className="lrf-grid lrf-grid--4">
                                    <div className="lrf-pf">
                                        <Label
                                            htmlFor="hire_date"
                                            className="lrf-pf__lbl"
                                            required
                                        >
                                            Hire Date
                                        </Label>
                                        <Input
                                            id="hire_date"
                                            type="date"
                                            className="h-9"
                                            value={form.data.hire_date}
                                            onChange={(event) =>
                                                form.setData(
                                                    'hire_date',
                                                    event.target.value,
                                                )
                                            }
                                            required
                                        />
                                        <InputError
                                            message={form.errors.hire_date}
                                        />
                                    </div>
                                </div>

                                <div className="mt-3">
                                    <HireChargesTable
                                        goodsRows={goodsRows}
                                        lines={form.data.goods_lines}
                                        lineFreights={lineFreights}
                                        rateTypeOptions={rateTypeOptions}
                                        customerFreight={visibleCustomerFreight}
                                        transporterFreightTotal={
                                            financials.transporterFreight
                                        }
                                        lineError={lineError}
                                        onChange={updateLine}
                                    />
                                </div>
                                <InputError
                                    message={form.errors.goods_lines}
                                    className="mt-2"
                                />

                                <div className="mt-4">
                                    <LrfSummaryMetrics
                                        className="lrf-summary-metrics--4"
                                        items={[
                                            {
                                                name: 'TR Rate',
                                                value: transporterRateSummary(
                                                    form.data.goods_lines,
                                                ),
                                                testId: 'hire-card-tr-rate',
                                            },
                                            {
                                                name: tdsPreview
                                                    ? `TDS (${tdsPercentLabel})`
                                                    : 'TDS',
                                                value: tdsAmountLabel,
                                                tone: 'warning',
                                                tinted: true,
                                                testId: 'hire-card-tds',
                                            },
                                            {
                                                name: 'Balance',
                                                value: formatAmount(netPayable),
                                                tone:
                                                    netPayable > 0
                                                        ? 'positive'
                                                        : netPayable < 0
                                                          ? 'negative'
                                                          : undefined,
                                                tinted: netPayable !== 0,
                                                testId: 'hire-card-balance',
                                            },
                                            ...(profitOrLoss !== null
                                                ? [
                                                      {
                                                          name:
                                                              profitOrLoss < 0
                                                                  ? 'Loss'
                                                                  : 'Profit',
                                                          value: formatAmount(
                                                              Math.abs(
                                                                  profitOrLoss,
                                                              ),
                                                          ),
                                                          tone: profitTone,
                                                          tinted: true,
                                                          testId: 'hire-card-profit-loss',
                                                      },
                                                  ]
                                                : []),
                                        ]}
                                    />
                                </div>
                            </LrfSection>
                        </div>

                        {adjustmentsEditable ? (
                            <FixedAdjustmentsSection
                                values={form.data.fixed_adjustments}
                                formErrors={
                                    form.errors as Record<string, string>
                                }
                                chargedWeightKg={
                                    goodsRows[0]?.charged_weight ??
                                    goodsRows[0]?.actual_weight ??
                                    null
                                }
                                onChange={(patch) =>
                                    form.setData('fixed_adjustments', {
                                        ...form.data.fixed_adjustments,
                                        ...patch,
                                    })
                                }
                            />
                        ) : null}

                        {isEdit ? (
                            <CustomAmountsSection
                                rows={form.data.custom_amounts}
                                total={customTotal}
                                formError={form.errors.custom_amounts}
                                onAdd={addCustomAmountRow}
                                onChange={updateCustomAmount}
                                onRemove={removeCustomAmount}
                            />
                        ) : null}

                        <div data-testid="lorry-hire-section-optional-details">
                            <LrfSection
                                step={2}
                                title={
                                    isEdit
                                        ? 'Remarks & Edit Reason'
                                        : 'Optional Details'
                                }
                                description={
                                    isEdit
                                        ? 'Optional note and mandatory audit reason for edit'
                                        : 'E-way bill and remarks'
                                }
                                tone="optional"
                                collapsible={!isEdit}
                                defaultOpen={
                                    isEdit || form.data.remarks.trim() !== ''
                                }
                            >
                                <div className="space-y-1">
                                    <Label htmlFor="remarks">Remark</Label>
                                    <Input
                                        id="remarks"
                                        value={form.data.remarks}
                                        onChange={(event) =>
                                            form.setData(
                                                'remarks',
                                                event.target.value,
                                            )
                                        }
                                        maxLength={2000}
                                        placeholder="Optional"
                                    />
                                    <InputError message={form.errors.remarks} />
                                </div>

                                {isEdit ? (
                                    <div className="mt-3 space-y-1">
                                        <Label htmlFor="edit_remark" required>
                                            Edit Remark
                                        </Label>
                                        <Input
                                            id="edit_remark"
                                            value={form.data.edit_remark}
                                            onChange={(event) =>
                                                form.setData(
                                                    'edit_remark',
                                                    event.target.value,
                                                )
                                            }
                                            maxLength={2000}
                                            placeholder="Why is this Lorry Hire being changed?"
                                            aria-invalid={
                                                Boolean(
                                                    form.errors.edit_remark,
                                                ) || undefined
                                            }
                                        />
                                        <InputError
                                            message={form.errors.edit_remark}
                                        />
                                    </div>
                                ) : null}
                            </LrfSection>
                        </div>

                        {isEdit ? (
                            <div data-testid="lorry-hire-section-financial-summary">
                                <LrfSection
                                    step={3}
                                    title="Financial summary"
                                    description="Effective freight, TDS, payable and revised balance after payments"
                                    tone="optional"
                                >
                                    <LrfSummaryMetrics
                                        items={[
                                            {
                                                name: 'Transporter Freight',
                                                value: formatAmount(
                                                    financials.transporterFreight,
                                                ),
                                                tone: 'info',
                                            },
                                            ...(customTotal !== 0
                                                ? [
                                                      {
                                                          name: 'Custom Amounts',
                                                          value: formatAmount(
                                                              customTotal,
                                                          ),
                                                      },
                                                  ]
                                                : []),
                                            {
                                                name: `Applicable TDS (${tdsPercentLabel})`,
                                                value: tdsAmountLabel,
                                                tone: 'warning',
                                            },
                                            ...(isEdit &&
                                            baselineAdjustmentsNet +
                                                fixedAdjustmentImpact !==
                                                0
                                                ? [
                                                      {
                                                          name: 'Freight Adjustments',
                                                          value: formatAmount(
                                                              baselineAdjustmentsNet +
                                                                  fixedAdjustmentImpact,
                                                          ),
                                                      },
                                                  ]
                                                : []),
                                            {
                                                name: 'Net Payable',
                                                value: formatAmount(netPayable),
                                                hero: !isEdit,
                                            },
                                            ...(isEdit
                                                ? [
                                                      {
                                                          name: 'Paid / adjusted',
                                                          value: formatAmount(
                                                              hire.settled_amount,
                                                          ),
                                                          tone: toneWhenNonZero(
                                                              hire.settled_amount,
                                                              'positive',
                                                          ),
                                                      },
                                                      {
                                                          name: 'Negative Adjusted Amount',
                                                          value: formatAmount(
                                                              hire.negative_adjusted_amount ??
                                                                  '0.00',
                                                          ),
                                                          tone: toneWhenNonZero(
                                                              hire.negative_adjusted_amount,
                                                              'negative',
                                                          ),
                                                      },
                                                      {
                                                          name: 'Revised Outstanding',
                                                          value: formatAmount(
                                                              netPayable -
                                                                  Number(
                                                                      hire.settled_amount,
                                                                  ),
                                                          ),
                                                          hero: true,
                                                      },
                                                  ]
                                                : []),
                                        ]}
                                    />
                                    {isEdit && hire.tds_locked_reason ? (
                                        <p className="mt-2 text-xs text-muted-foreground">
                                            {hire.tds_locked_reason}
                                        </p>
                                    ) : tdsPreview?.explanation ? (
                                        <p className="mt-2 text-xs text-muted-foreground">
                                            {tdsPreview.explanation}
                                        </p>
                                    ) : null}
                                    {isEdit && hire.has_unloading_adjustment ? (
                                        <p className="mt-1 text-xs text-muted-foreground">
                                            An unloading weight adjustment
                                            applies; the final freight is
                                            confirmed on review.
                                        </p>
                                    ) : null}
                                </LrfSection>
                            </div>
                        ) : null}

                        <LrfActions>
                            <Button
                                asChild
                                type="button"
                                variant="outline"
                                disabled={busy}
                                className="lrf-btn lrf-btn--outline"
                            >
                                <Link href={urls.lr_show}>Cancel</Link>
                            </Button>
                            <Button
                                type="submit"
                                disabled={busy}
                                className="lrf-btn lrf-btn--brand"
                            >
                                {isEdit
                                    ? busy
                                        ? 'Checking…'
                                        : 'Review changes'
                                    : form.processing
                                      ? 'Creating…'
                                      : 'Create Lorry Hire'}
                            </Button>
                        </LrfActions>
                    </form>
                )}

                {isEdit ? (
                    <FormConfirmationDialog
                        open={confirmOpen && plan !== null}
                        onOpenChange={(open) => {
                            if (!open && form.processing) {
                                return;
                            }
                            setConfirmOpen(open);
                        }}
                        size="large"
                        processing={form.processing}
                        mode="edit"
                        title="Save Lorry Hire changes?"
                        description="Previous and proposed values are recalculated by the server, including payments already recorded."
                        changes={
                            plan !== null
                                ? revisionChanges(plan, goodsRows)
                                : []
                        }
                        supplementarySections={
                            plan !== null ? editSupplementarySections(plan) : []
                        }
                        remark={form.data.edit_remark.trim()}
                        onConfirm={() => submitHire(false)}
                        confirmLabel="Save changes"
                    />
                ) : (
                    <FormConfirmationDialog
                        open={confirmOpen}
                        onOpenChange={(open) => {
                            if (!open && form.processing) {
                                return;
                            }
                            setConfirmOpen(open);
                        }}
                        size="large"
                        processing={form.processing}
                        mode="create"
                        title="Create this Lorry Hire?"
                        description="Review the Bilty, hire details and financial summary before submitting."
                        sections={createReviewSections()}
                        onConfirm={() => submitHire(false)}
                        confirmLabel="Create Lorry Hire"
                        onSecondaryConfirm={
                            permissions.can_create_voucher
                                ? () => submitHire(true)
                                : undefined
                        }
                        secondaryConfirmLabel="Create & Record Voucher"
                    />
                )}
            </LrfPage>

            {isEdit &&
            memoDeliverOpen &&
            memoUrls &&
            operational_delivery?.lorry_receipt_id ? (
                <MemoPodDialog
                    open={memoDeliverOpen}
                    onOpenChange={setMemoDeliverOpen}
                    lorryReceiptIds={[operational_delivery.lorry_receipt_id]}
                    urls={memoUrls}
                    onAssigned={() => {
                        setMemoDeliverOpen(false);
                        router.reload();
                    }}
                />
            ) : null}
        </>
    );
}
