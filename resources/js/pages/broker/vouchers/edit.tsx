import { Head, Link, useForm } from '@inertiajs/react';
import { useState } from 'react';
import { FormConfirmationDialog } from '@/components/form-confirmation/form-confirmation-dialog';
import type { FieldReview } from '@/components/form-confirmation/types';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    LrfPage,
    LrfSection,
} from '@/pages/branch/lorry-receipts/lr-form-sections';
import { formatAmount } from '@/lib/display-format';

type Props = {
    voucher: {
        id: string;
        voucher_number: string;
        status: string;
        amount: string;
        payment_type: string;
        payment_mode: string;
        voucher_date: string;
        bank_cash_account_id: string;
        pump_reference: string;
        remark: string;
        max_amount: string | null;
        hire_number: string | null;
        lr_number: string | null;
        transporter_name: string | null;
    };
    paymentTypeOptions: Array<{ value: string; label: string }>;
    paymentModeOptions: Array<{ value: string; label: string }>;
    bankCashAccounts: Array<{ id: string; name: string }>;
    urls: {
        show: string;
        update: string;
    };
};

export default function VoucherEdit({
    voucher,
    paymentTypeOptions,
    paymentModeOptions,
    bankCashAccounts,
    urls,
}: Props) {
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [reviewFields, setReviewFields] = useState<FieldReview[]>([]);

    const form = useForm({
        amount: voucher.amount,
        payment_type: voucher.payment_type,
        payment_mode: voucher.payment_mode,
        voucher_date: voucher.voucher_date,
        bank_cash_account_id: voucher.bank_cash_account_id,
        pump_reference: voucher.pump_reference,
        remark: voucher.remark,
    });

    const openConfirmation = (event: React.FormEvent) => {
        event.preventDefault();
        setReviewFields([
            { label: 'Voucher #', value: voucher.voucher_number },
            { label: 'Amount', value: form.data.amount },
            { label: 'Payment type', value: form.data.payment_type },
            { label: 'Payment mode', value: form.data.payment_mode },
            { label: 'Date', value: form.data.voucher_date },
            { label: 'Remark', value: form.data.remark },
        ]);
        setConfirmOpen(true);
    };

    return (
        <>
            <Head title={`Edit Voucher ${voucher.voucher_number}`} />
            <LrfPage
                title={`Edit Voucher ${voucher.voucher_number}`}
                subtitle={`${voucher.hire_number ?? 'Lorry Hire'}${voucher.transporter_name ? ` · ${voucher.transporter_name}` : ''}`}
                backHref={urls.show}
                backLabel="Back to voucher"
            >
                <form onSubmit={openConfirmation} className="space-y-4">
                    <LrfSection
                        step={1}
                        tone="receipt"
                        title="Voucher payment details"
                        description="Adjust payment amount, mode, date or reference before settlement."
                    >
                        <div className="grid gap-4 md:grid-cols-2">
                            <div className="space-y-2">
                                <Label htmlFor="amount" required>
                                    Payment amount
                                    {voucher.max_amount
                                        ? ` (Max ${formatAmount(voucher.max_amount)})`
                                        : ''}
                                </Label>
                                <Input
                                    id="amount"
                                    name="amount"
                                    type="number"
                                    step="0.01"
                                    min="0.01"
                                    value={form.data.amount}
                                    onChange={(e) =>
                                        form.setData('amount', e.target.value)
                                    }
                                    required
                                />
                                <InputError message={form.errors.amount} />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="voucher_date" required>
                                    Voucher date
                                </Label>
                                <Input
                                    id="voucher_date"
                                    name="voucher_date"
                                    type="date"
                                    value={form.data.voucher_date}
                                    onChange={(e) =>
                                        form.setData(
                                            'voucher_date',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                                <InputError
                                    message={form.errors.voucher_date}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="payment_type" required>
                                    Payment type
                                </Label>
                                <select
                                    id="payment_type"
                                    name="payment_type"
                                    value={form.data.payment_type}
                                    onChange={(e) =>
                                        form.setData(
                                            'payment_type',
                                            e.target.value,
                                        )
                                    }
                                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                                    required
                                >
                                    {paymentTypeOptions.map((opt) => (
                                        <option
                                            key={opt.value}
                                            value={opt.value}
                                        >
                                            {opt.label}
                                        </option>
                                    ))}
                                </select>
                                <InputError
                                    message={form.errors.payment_type}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="payment_mode" required>
                                    Payment mode
                                </Label>
                                <select
                                    id="payment_mode"
                                    name="payment_mode"
                                    value={form.data.payment_mode}
                                    onChange={(e) =>
                                        form.setData(
                                            'payment_mode',
                                            e.target.value,
                                        )
                                    }
                                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                                    required
                                >
                                    {paymentModeOptions.map((opt) => (
                                        <option
                                            key={opt.value}
                                            value={opt.value}
                                        >
                                            {opt.label}
                                        </option>
                                    ))}
                                </select>
                                <InputError
                                    message={form.errors.payment_mode}
                                />
                            </div>

                            {form.data.payment_mode === 'bank' ? (
                                <div className="space-y-2">
                                    <Label htmlFor="bank_cash_account_id">
                                        Bank account
                                    </Label>
                                    <select
                                        id="bank_cash_account_id"
                                        name="bank_cash_account_id"
                                        value={form.data.bank_cash_account_id}
                                        onChange={(e) =>
                                            form.setData(
                                                'bank_cash_account_id',
                                                e.target.value,
                                            )
                                        }
                                        className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                                    >
                                        <option value="">Select bank</option>
                                        {bankCashAccounts.map((acc) => (
                                            <option key={acc.id} value={acc.id}>
                                                {acc.name}
                                            </option>
                                        ))}
                                    </select>
                                    <InputError
                                        message={
                                            form.errors.bank_cash_account_id
                                        }
                                    />
                                </div>
                            ) : null}

                            {form.data.payment_mode === 'paid_to_pump' ? (
                                <div className="space-y-2">
                                    <Label htmlFor="pump_reference" required>
                                        Pump name / reference
                                    </Label>
                                    <Input
                                        id="pump_reference"
                                        name="pump_reference"
                                        value={form.data.pump_reference}
                                        onChange={(e) =>
                                            form.setData(
                                                'pump_reference',
                                                e.target.value,
                                            )
                                        }
                                        required
                                    />
                                    <InputError
                                        message={form.errors.pump_reference}
                                    />
                                </div>
                            ) : null}

                            <div className="space-y-2 md:col-span-2">
                                <Label htmlFor="remark" required>
                                    Edit remark
                                </Label>
                                <textarea
                                    id="remark"
                                    name="remark"
                                    rows={3}
                                    value={form.data.remark}
                                    onChange={(e) =>
                                        form.setData('remark', e.target.value)
                                    }
                                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                    required
                                />
                                <InputError message={form.errors.remark} />
                            </div>
                        </div>
                    </LrfSection>

                    <div className="flex items-center justify-end gap-3">
                        <Button asChild variant="outline">
                            <Link href={urls.show}>Cancel</Link>
                        </Button>
                        <Button
                            type="submit"
                            variant="primary"
                            disabled={form.processing}
                        >
                            Save changes
                        </Button>
                    </div>
                </form>

                <FormConfirmationDialog
                    mode="edit"
                    open={confirmOpen}
                    onOpenChange={setConfirmOpen}
                    title="Confirm Voucher Update"
                    description="Verify the updated payment details."
                    fields={reviewFields}
                    confirmLabel="Save changes"
                    processing={form.processing}
                    onConfirm={() => {
                        setConfirmOpen(false);
                        form.put(urls.update);
                    }}
                />
            </LrfPage>
        </>
    );
}
