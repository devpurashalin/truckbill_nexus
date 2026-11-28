import { Form, Head, Link } from '@inertiajs/react';
import { useState } from 'react';
import { AppIndexListCard, AppIndexPage } from '@/components/app-index-page';
import { SearchableCombobox } from '@/components/searchable-combobox';
import { SearchablePartySelect } from '@/components/searchable-party-select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Props = {
    deliveryReceipt: {
        id: string;
        dr_number: string;
        dr_date: string | null;
        haste: string | null;
        payment_mode: string;
        payment_due_from_party_id: string | null;
        bank_cash_account_id: string | null;
        freight: string;
        handling_charge: string;
        delivery_charge: string;
        stationery_charge: string;
        demurrage: string;
        cartage_charge: string;
        other_charge: string;
        gst_on: string;
        gst_pay_by: string;
        less_amount: string;
        remark: string | null;
    };
    paymentModeOptions: Array<{ value: string; label: string }>;
    bankCashAccounts: Array<{ id: string; name: string }>;
    dueFromParties: Array<{ id: string; name: string }>;
    urls: { index: string; show: string; update: string };
};

export default function PartloadDeliveryReceiptEdit({
    deliveryReceipt,
    paymentModeOptions,
    bankCashAccounts,
    dueFromParties,
    urls,
}: Props) {
    const [paymentMode, setPaymentMode] = useState(
        deliveryReceipt.payment_mode,
    );
    const [bankCashAccountId, setBankCashAccountId] = useState(
        deliveryReceipt.bank_cash_account_id ?? '',
    );
    const [dueFromPartyId, setDueFromPartyId] = useState(
        deliveryReceipt.payment_due_from_party_id ?? '',
    );

    const needsBankCash = paymentMode === 'cash' || paymentMode === 'bank';
    const needsDueFrom = paymentMode === 'due';

    return (
        <>
            <Head title={`Edit ${deliveryReceipt.dr_number}`} />
            <AppIndexPage>
                <AppIndexListCard
                    title={`Edit Delivery Receipt ${deliveryReceipt.dr_number}`}
                    toolbar={
                        <Button asChild variant="outline" size="sm">
                            <Link href={urls.show}>Back</Link>
                        </Button>
                    }
                >
                    <Form
                        action={urls.update}
                        method="put"
                        className="space-y-4 p-4"
                    >
                        {({ errors, processing }) => (
                            <>
                                <div className="grid gap-3 md:grid-cols-3">
                                    <div className="space-y-1">
                                        <Label htmlFor="dr_date" required>
                                            DR Date
                                        </Label>
                                        <Input
                                            id="dr_date"
                                            name="dr_date"
                                            type="date"
                                            defaultValue={
                                                deliveryReceipt.dr_date ?? ''
                                            }
                                            required
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="haste">Haste</Label>
                                        <Input
                                            id="haste"
                                            name="haste"
                                            defaultValue={
                                                deliveryReceipt.haste ?? ''
                                            }
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="payment_mode" required>
                                            Payment Mode
                                        </Label>
                                        <select
                                            id="payment_mode"
                                            name="payment_mode"
                                            value={paymentMode}
                                            onChange={(e) =>
                                                setPaymentMode(e.target.value)
                                            }
                                            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                                        >
                                            {paymentModeOptions.map((o) => (
                                                <option
                                                    key={o.value}
                                                    value={o.value}
                                                >
                                                    {o.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="freight" required>
                                            Freight
                                        </Label>
                                        <Input
                                            id="freight"
                                            name="freight"
                                            type="number"
                                            step="0.01"
                                            defaultValue={
                                                deliveryReceipt.freight
                                            }
                                            required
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
                                            defaultValue={
                                                deliveryReceipt.handling_charge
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
                                            defaultValue={
                                                deliveryReceipt.delivery_charge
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
                                            defaultValue={
                                                deliveryReceipt.stationery_charge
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
                                            defaultValue={
                                                deliveryReceipt.demurrage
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
                                            defaultValue={
                                                deliveryReceipt.cartage_charge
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
                                            defaultValue={
                                                deliveryReceipt.other_charge
                                            }
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="gst_on">GST On</Label>
                                        <select
                                            id="gst_on"
                                            name="gst_on"
                                            defaultValue={
                                                deliveryReceipt.gst_on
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
                                            defaultValue={
                                                deliveryReceipt.gst_pay_by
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
                                            defaultValue={
                                                deliveryReceipt.less_amount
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
                                                roles={[
                                                    'customer',
                                                    'consignee',
                                                ]}
                                                value={dueFromPartyId}
                                                onValueChange={
                                                    setDueFromPartyId
                                                }
                                                required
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
                                                options={bankCashAccounts.map(
                                                    (a) => ({
                                                        id: a.id,
                                                        label: a.name,
                                                    }),
                                                )}
                                                value={bankCashAccountId}
                                                onValueChange={
                                                    setBankCashAccountId
                                                }
                                                required
                                                error={
                                                    errors.bank_cash_account_id
                                                }
                                            />
                                        </div>
                                    ) : null}

                                    <div className="space-y-1 md:col-span-3">
                                        <Label htmlFor="remark">Remark</Label>
                                        <Input
                                            id="remark"
                                            name="remark"
                                            defaultValue={
                                                deliveryReceipt.remark ?? ''
                                            }
                                        />
                                    </div>
                                    <div className="space-y-1 md:col-span-3">
                                        <Label htmlFor="edit_remark" required>
                                            Edit Remark
                                        </Label>
                                        <Input
                                            id="edit_remark"
                                            name="edit_remark"
                                            required
                                            placeholder="Reason for editing Delivery Receipt"
                                        />
                                        {errors.edit_remark ? (
                                            <p className="text-xs text-destructive">
                                                {errors.edit_remark}
                                            </p>
                                        ) : null}
                                    </div>
                                </div>

                                {errors.financial_year_id ? (
                                    <p className="text-sm text-destructive">
                                        {errors.financial_year_id}
                                    </p>
                                ) : null}

                                <Button type="submit" disabled={processing}>
                                    Save Delivery Receipt
                                </Button>
                            </>
                        )}
                    </Form>
                </AppIndexListCard>
            </AppIndexPage>
        </>
    );
}
