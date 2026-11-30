import { Form, Head, Link } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import { AppIndexListCard, AppIndexPage } from '@/components/app-index-page';
import {
    QuickCreateBankCashSheet,
    type QuickCreatedBankCashAccount,
} from '@/components/masters/quick-create-bank-cash-sheet';
import {
    SearchableCombobox,
    type ComboboxOption,
} from '@/components/searchable-combobox';
import { SearchablePartySelect } from '@/components/searchable-party-select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatAmount, formatPercent } from '@/lib/display-format';

type PartyOption = {
    id: string;
    name: string;
    city?: string | null;
    state?: string | null;
    contact_number?: string | null;
};

type GrSource = {
    key: string;
    label: string;
    lorry_receipt_id: string;
    partload_inward_line_id: string | null;
    lr_number: string;
    consignee_name: string | null;
    freight: string;
};

type Props = {
    lorryReceipt: {
        id: string;
        lr_number: string | null;
        freight_total: string;
        consignee_name: string | null;
        billing_customer_name?: string | null;
    } | null;
    partload_inward_line_id: string | null;
    gr_sources?: GrSource[];
    gst_rate?: number;
    gst_exemption_limit?: number;
    paymentModeOptions: Array<{ value: string; label: string }>;
    bankCashAccounts: Array<{ id: string; name: string }>;
    dueFromParties: PartyOption[];
    permissions?: {
        can_create_bank_cash?: boolean;
        can_create_party?: boolean;
    };
    urls: {
        index?: string;
        store: string;
        gr_lookup?: string;
        bank_cash_store?: string;
        parties_options?: string;
        parties_store?: string;
    };
};

export default function PartloadDeliveryReceiptCreate({
    lorryReceipt,
    partload_inward_line_id: initialInwardLineId,
    gr_sources = [],
    gst_rate = 0,
    gst_exemption_limit = 0,
    paymentModeOptions,
    bankCashAccounts: initialBankCashAccounts,
    dueFromParties,
    permissions,
    urls,
}: Props) {
    const [selectedLrId, setSelectedLrId] = useState(lorryReceipt?.id ?? '');
    const [inwardLineId, setInwardLineId] = useState(initialInwardLineId ?? '');
    const [freight, setFreight] = useState(
        lorryReceipt?.freight_total ?? '0.00',
    );
    const [handlingCharge, setHandlingCharge] = useState('0');
    const [deliveryCharge, setDeliveryCharge] = useState('0');
    const [stationeryCharge, setStationeryCharge] = useState('0');
    const [demurrage, setDemurrage] = useState('0');
    const [cartageCharge, setCartageCharge] = useState('0');
    const [otherCharge, setOtherCharge] = useState('0');
    const [gstOn, setGstOn] = useState('total_charge');
    const [gstPayBy, setGstPayBy] = useState('Consignee');
    const [lessAmount, setLessAmount] = useState('0');

    const [paymentMode, setPaymentMode] = useState(
        paymentModeOptions[0]?.value ?? 'due',
    );
    const [bankCashAccounts, setBankCashAccounts] = useState(
        initialBankCashAccounts,
    );
    const [bankCashAccountId, setBankCashAccountId] = useState('');
    const [dueFromPartyId, setDueFromPartyId] = useState('');
    const [bankCashQuickCreateOpen, setBankCashQuickCreateOpen] =
        useState(false);

    const needsBankCash = paymentMode === 'cash' || paymentMode === 'bank';
    const needsDueFrom = paymentMode === 'due';
    const canQuickCreateBankCash =
        Boolean(permissions?.can_create_bank_cash) &&
        Boolean(urls.bank_cash_store);

    const accountOptions: ComboboxOption[] = useMemo(
        () =>
            bankCashAccounts.map((account) => ({
                id: account.id,
                label: account.name,
            })),
        [bankCashAccounts],
    );

    const gross =
        Number(freight || 0) +
        Number(handlingCharge || 0) +
        Number(deliveryCharge || 0) +
        Number(stationeryCharge || 0) +
        Number(demurrage || 0) +
        Number(cartageCharge || 0) +
        Number(otherCharge || 0);
    const otherSum = gross - Number(freight || 0);
    const taxableBase =
        gstOn === 'freight_only'
            ? Number(freight || 0)
            : gstOn === 'other_charges'
              ? otherSum
              : gross;
    const isExempt =
        gstPayBy.toLowerCase() === 'exempted' ||
        (gst_exemption_limit > 0 && gross <= gst_exemption_limit) ||
        gst_rate <= 0;
    const estimatedGst = isExempt ? 0 : (taxableBase * gst_rate) / 100;
    const estimatedFinal = gross + estimatedGst - Number(lessAmount || 0);

    const handleGrSelect = async (key: string) => {
        if (!key) {
            return;
        }
        const matched = gr_sources.find((s) => s.key === key);
        if (matched) {
            setSelectedLrId(matched.lorry_receipt_id);
            setInwardLineId(matched.partload_inward_line_id ?? '');
            setFreight(matched.freight);
        }
        if (urls.gr_lookup) {
            try {
                const res = await fetch(
                    `${urls.gr_lookup}?key=${encodeURIComponent(key)}`,
                    { headers: { Accept: 'application/json' } },
                );
                if (res.ok) {
                    const body = await res.json();
                    if (body.data) {
                        setSelectedLrId(body.data.lorry_receipt_id ?? '');
                        setInwardLineId(
                            body.data.partload_inward_line_id ?? '',
                        );
                        setFreight(body.data.freight ?? '0.00');
                    }
                }
            } catch {
                // Keep locally selected source fallback
            }
        }
    };

    return (
        <>
            <Head
                title={
                    lorryReceipt
                        ? `DR for ${lorryReceipt.lr_number}`
                        : 'Create Delivery Receipt'
                }
            />
            <AppIndexPage>
                <AppIndexListCard
                    title={
                        lorryReceipt
                            ? `Delivery Receipt · ${lorryReceipt.lr_number}`
                            : 'Create Delivery Receipt'
                    }
                    toolbar={
                        urls.index ? (
                            <Button asChild variant="outline" size="sm">
                                <Link href={urls.index}>Register</Link>
                            </Button>
                        ) : null
                    }
                >
                    {lorryReceipt ? (
                        <p className="px-4 pt-3 text-sm text-muted-foreground">
                            {[
                                lorryReceipt.billing_customer_name
                                    ? `Customer ${lorryReceipt.billing_customer_name}`
                                    : null,
                                lorryReceipt.consignee_name
                                    ? `Consignee ${lorryReceipt.consignee_name}`
                                    : null,
                            ]
                                .filter(Boolean)
                                .join(' · ')}
                        </p>
                    ) : null}

                    <Form
                        action={urls.store}
                        method="post"
                        className="space-y-4 p-4"
                    >
                        {({ errors, processing }) => (
                            <>
                                {!lorryReceipt && gr_sources.length > 0 ? (
                                    <div className="space-y-1">
                                        <Label htmlFor="gr_source">
                                            Select GR / Bilty
                                        </Label>
                                        <select
                                            id="gr_source"
                                            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                                            onChange={(e) =>
                                                void handleGrSelect(
                                                    e.target.value,
                                                )
                                            }
                                            defaultValue=""
                                        >
                                            <option value="">
                                                Select pending GR…
                                            </option>
                                            {gr_sources.map((src) => (
                                                <option
                                                    key={src.key}
                                                    value={src.key}
                                                >
                                                    {src.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                ) : null}

                                <input
                                    type="hidden"
                                    name="lorry_receipt_id"
                                    value={selectedLrId}
                                />
                                {inwardLineId ? (
                                    <input
                                        type="hidden"
                                        name="partload_inward_line_id"
                                        value={inwardLineId}
                                    />
                                ) : null}

                                <div className="grid gap-3 md:grid-cols-3">
                                    <div className="space-y-1">
                                        <Label htmlFor="dr_date">Date</Label>
                                        <Input
                                            id="dr_date"
                                            name="dr_date"
                                            type="date"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="haste">Haste</Label>
                                        <Input id="haste" name="haste" />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="payment_mode" required>
                                            Payment Mode
                                        </Label>
                                        <select
                                            id="payment_mode"
                                            name="payment_mode"
                                            required
                                            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                                            value={paymentMode}
                                            onChange={(event) => {
                                                const next = event.target.value;
                                                setPaymentMode(next);
                                                if (next !== 'due') {
                                                    setDueFromPartyId('');
                                                }
                                            }}
                                        >
                                            {paymentModeOptions.map(
                                                (option) => (
                                                    <option
                                                        key={option.value}
                                                        value={option.value}
                                                    >
                                                        {option.label}
                                                    </option>
                                                ),
                                            )}
                                        </select>
                                        {errors.payment_mode ? (
                                            <p className="text-sm text-destructive">
                                                {errors.payment_mode}
                                            </p>
                                        ) : null}
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="freight">Freight</Label>
                                        <Input
                                            id="freight"
                                            name="freight"
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            value={freight}
                                            onChange={(e) =>
                                                setFreight(e.target.value)
                                            }
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="handling_charge">
                                            Handling
                                        </Label>
                                        <Input
                                            id="handling_charge"
                                            name="handling_charge"
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            value={handlingCharge}
                                            onChange={(e) =>
                                                setHandlingCharge(
                                                    e.target.value,
                                                )
                                            }
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="delivery_charge">
                                            Delivery
                                        </Label>
                                        <Input
                                            id="delivery_charge"
                                            name="delivery_charge"
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            value={deliveryCharge}
                                            onChange={(e) =>
                                                setDeliveryCharge(
                                                    e.target.value,
                                                )
                                            }
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="stationery_charge">
                                            Stationery
                                        </Label>
                                        <Input
                                            id="stationery_charge"
                                            name="stationery_charge"
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            value={stationeryCharge}
                                            onChange={(e) =>
                                                setStationeryCharge(
                                                    e.target.value,
                                                )
                                            }
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="demurrage">
                                            Demurrage
                                        </Label>
                                        <Input
                                            id="demurrage"
                                            name="demurrage"
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            value={demurrage}
                                            onChange={(e) =>
                                                setDemurrage(e.target.value)
                                            }
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="cartage_charge">
                                            Cartage
                                        </Label>
                                        <Input
                                            id="cartage_charge"
                                            name="cartage_charge"
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            value={cartageCharge}
                                            onChange={(e) =>
                                                setCartageCharge(e.target.value)
                                            }
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="other_charge">
                                            Other Charge
                                        </Label>
                                        <Input
                                            id="other_charge"
                                            name="other_charge"
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            value={otherCharge}
                                            onChange={(e) =>
                                                setOtherCharge(e.target.value)
                                            }
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="gst_on">GST On</Label>
                                        <select
                                            id="gst_on"
                                            name="gst_on"
                                            value={gstOn}
                                            onChange={(e) =>
                                                setGstOn(e.target.value)
                                            }
                                            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                                        >
                                            <option value="total_charge">
                                                Total Charge
                                            </option>
                                            <option value="freight_only">
                                                Freight Only
                                            </option>
                                            <option value="other_charges">
                                                Other Charges
                                            </option>
                                        </select>
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="gst_pay_by">
                                            GST Pay By
                                        </Label>
                                        <select
                                            id="gst_pay_by"
                                            name="gst_pay_by"
                                            value={gstPayBy}
                                            onChange={(e) =>
                                                setGstPayBy(e.target.value)
                                            }
                                            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                                        >
                                            <option value="Consignee">
                                                Consignee
                                            </option>
                                            <option value="Consignor">
                                                Consignor
                                            </option>
                                            <option value="GTA">GTA</option>
                                            <option value="Exempted">
                                                Exempted
                                            </option>
                                        </select>
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="less_amount">
                                            Less Amount
                                        </Label>
                                        <Input
                                            id="less_amount"
                                            name="less_amount"
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            value={lessAmount}
                                            onChange={(e) =>
                                                setLessAmount(e.target.value)
                                            }
                                        />
                                    </div>
                                    {needsDueFrom ? (
                                        <div className="space-y-1 md:col-span-2">
                                            <SearchablePartySelect
                                                id="payment_due_from_party_id"
                                                name="payment_due_from_party_id"
                                                label="Payment Due From"
                                                options={dueFromParties}
                                                searchUrl={urls.parties_options}
                                                roles={[
                                                    'customer',
                                                    'consignee',
                                                ]}
                                                value={dueFromPartyId}
                                                onValueChange={
                                                    setDueFromPartyId
                                                }
                                                required
                                                createStoreUrl={
                                                    permissions?.can_create_party
                                                        ? urls.parties_store
                                                        : undefined
                                                }
                                                createRole="customer"
                                                emptyMessage="No customers or consignees found."
                                                error={
                                                    errors.payment_due_from_party_id
                                                }
                                            />
                                        </div>
                                    ) : null}
                                    {needsBankCash ? (
                                        <div className="space-y-1 md:col-span-2">
                                            <SearchableCombobox
                                                id="bank_cash_account_id"
                                                name="bank_cash_account_id"
                                                label="Cash / Bank account"
                                                options={accountOptions}
                                                value={bankCashAccountId}
                                                onValueChange={
                                                    setBankCashAccountId
                                                }
                                                required
                                                placeholder="Search account…"
                                                emptyMessage="No bank/cash accounts in this branch."
                                                error={
                                                    errors.bank_cash_account_id
                                                }
                                                addAction={
                                                    canQuickCreateBankCash
                                                        ? {
                                                              label: '+ Add',
                                                              onClick: () =>
                                                                  setBankCashQuickCreateOpen(
                                                                      true,
                                                                  ),
                                                          }
                                                        : undefined
                                                }
                                            />
                                        </div>
                                    ) : null}
                                </div>

                                <div className="rounded border bg-muted/30 px-3 py-2 text-sm">
                                    Estimated GST ({formatPercent(gst_rate)}):{' '}
                                    <strong>
                                        {formatAmount(estimatedGst)}
                                    </strong>{' '}
                                    · Final Total:{' '}
                                    <strong>
                                        {formatAmount(estimatedFinal)}
                                    </strong>
                                </div>

                                {errors.lorry_receipt_id ? (
                                    <p className="text-sm text-destructive">
                                        {errors.lorry_receipt_id}
                                    </p>
                                ) : null}
                                <Button type="submit" disabled={processing}>
                                    Post Delivery Receipt
                                </Button>
                            </>
                        )}
                    </Form>
                </AppIndexListCard>
            </AppIndexPage>

            {bankCashQuickCreateOpen && urls.bank_cash_store ? (
                <QuickCreateBankCashSheet
                    open={bankCashQuickCreateOpen}
                    onOpenChange={setBankCashQuickCreateOpen}
                    storeUrl={urls.bank_cash_store}
                    onCreated={(account: QuickCreatedBankCashAccount) => {
                        setBankCashAccounts((current) =>
                            current.some((row) => row.id === account.id)
                                ? current
                                : [
                                      ...current,
                                      {
                                          id: account.id,
                                          name: account.name,
                                      },
                                  ],
                        );
                        setBankCashAccountId(account.id);
                        setBankCashQuickCreateOpen(false);
                    }}
                />
            ) : null}
        </>
    );
}
