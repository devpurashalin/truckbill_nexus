import { Form, Head, Link } from '@inertiajs/react';
import { AppIndexListCard, AppIndexPage } from '@/components/app-index-page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatAmount, formatQuantity } from '@/lib/display-format';

type Props = {
    permissions: {
        can_edit: boolean;
        can_delete: boolean;
    };
    deliveryReceipt: {
        id: string;
        dr_number: string;
        dr_date: string | null;
        consignee_name: string | null;
        haste: string | null;
        payment_mode_label: string;
        due_from_name: string | null;
        freight: string;
        handling_charge: string;
        delivery_charge: string;
        stationery_charge: string;
        demurrage: string;
        cartage_charge: string;
        other_charge: string;
        gst_on: string;
        gst_rate: string;
        gst_amount: string;
        gst_pay_by: string;
        less_amount: string;
        final_amount: string;
        remark: string | null;
        edit_remark: string | null;
        lr: {
            id: string;
            lr_number: string;
            consignor_name: string | null;
            consignee_name: string | null;
            from_station_name: string | null;
            to_station_name: string | null;
            goods_name: string | null;
            packages: number | null;
            show_url: string;
        } | null;
        accounting_voucher: {
            voucher_number: string;
            voucher_type: string;
            voucher_date: string | null;
            total_debit: string;
            show_url: string;
        } | null;
    };
    urls: {
        index: string;
        edit: string;
        destroy: string;
        print: string;
    };
};

export default function PartloadDeliveryReceiptShow({
    permissions,
    deliveryReceipt,
    urls,
}: Props) {
    return (
        <>
            <Head title={`Delivery Receipt ${deliveryReceipt.dr_number}`} />
            <AppIndexPage>
                <AppIndexListCard
                    title={`Delivery Receipt ${deliveryReceipt.dr_number}`}
                    toolbar={
                        <div className="flex flex-wrap gap-2">
                            <Button asChild variant="outline" size="sm">
                                <Link href={urls.index}>Register</Link>
                            </Button>
                            <Button asChild variant="outline" size="sm">
                                <Link href={urls.print}>Print</Link>
                            </Button>
                            {permissions.can_edit ? (
                                <Button asChild size="sm">
                                    <Link href={urls.edit}>Edit</Link>
                                </Button>
                            ) : null}
                        </div>
                    }
                >
                    <div className="grid gap-3 p-4 text-sm md:grid-cols-3">
                        <div>
                            <div className="text-muted-foreground">Date</div>
                            <div className="font-medium">
                                {deliveryReceipt.dr_date}
                            </div>
                        </div>
                        <div>
                            <div className="text-muted-foreground">
                                Payment Mode
                            </div>
                            <div className="font-medium">
                                {deliveryReceipt.payment_mode_label}
                                {deliveryReceipt.due_from_name
                                    ? ` (${deliveryReceipt.due_from_name})`
                                    : ''}
                            </div>
                        </div>
                        <div>
                            <div className="text-muted-foreground">Haste</div>
                            <div className="font-medium">
                                {deliveryReceipt.haste ?? '—'}
                            </div>
                        </div>
                        {deliveryReceipt.lr ? (
                            <>
                                <div>
                                    <div className="text-muted-foreground">
                                        Bilty No.
                                    </div>
                                    <Link
                                        href={deliveryReceipt.lr.show_url}
                                        className="font-medium text-primary hover:underline"
                                    >
                                        {deliveryReceipt.lr.lr_number}
                                    </Link>
                                </div>
                                <div>
                                    <div className="text-muted-foreground">
                                        Consignor → Consignee
                                    </div>
                                    <div className="font-medium">
                                        {deliveryReceipt.lr.consignor_name ??
                                            '—'}{' '}
                                        →{' '}
                                        {deliveryReceipt.lr.consignee_name ??
                                            '—'}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-muted-foreground">
                                        Route & Goods
                                    </div>
                                    <div className="font-medium">
                                        {deliveryReceipt.lr.from_station_name ??
                                            '—'}{' '}
                                        →{' '}
                                        {deliveryReceipt.lr.to_station_name ??
                                            '—'}{' '}
                                        ({deliveryReceipt.lr.goods_name ?? '—'},{' '}
                                        {formatQuantity(
                                            deliveryReceipt.lr.packages ?? 0,
                                        )}{' '}
                                        pkgs)
                                    </div>
                                </div>
                            </>
                        ) : null}
                    </div>

                    <div className="grid gap-2 border-t px-4 py-3 text-sm md:grid-cols-4">
                        <p>Freight: {formatAmount(deliveryReceipt.freight)}</p>
                        <p>
                            Handling:{' '}
                            {formatAmount(deliveryReceipt.handling_charge)}
                        </p>
                        <p>
                            Delivery:{' '}
                            {formatAmount(deliveryReceipt.delivery_charge)}
                        </p>
                        <p>
                            Stationery:{' '}
                            {formatAmount(deliveryReceipt.stationery_charge)}
                        </p>
                        <p>
                            Demurrage: {formatAmount(deliveryReceipt.demurrage)}
                        </p>
                        <p>
                            Cartage:{' '}
                            {formatAmount(deliveryReceipt.cartage_charge)}
                        </p>
                        <p>
                            Other: {formatAmount(deliveryReceipt.other_charge)}
                        </p>
                        <p>
                            GST ({deliveryReceipt.gst_pay_by},{' '}
                            {deliveryReceipt.gst_on}):{' '}
                            {formatAmount(deliveryReceipt.gst_amount)}
                        </p>
                        <p>Less: {formatAmount(deliveryReceipt.less_amount)}</p>
                        <p className="font-semibold">
                            Final Amount:{' '}
                            {formatAmount(deliveryReceipt.final_amount)}
                        </p>
                    </div>

                    {deliveryReceipt.accounting_voucher ? (
                        <div className="border-t px-4 py-3 text-sm">
                            Accounting Voucher:{' '}
                            <Link
                                href={
                                    deliveryReceipt.accounting_voucher.show_url
                                }
                                className="font-medium text-primary hover:underline"
                            >
                                {
                                    deliveryReceipt.accounting_voucher
                                        .voucher_number
                                }
                            </Link>{' '}
                            ({deliveryReceipt.accounting_voucher.voucher_type} ·{' '}
                            {formatAmount(
                                deliveryReceipt.accounting_voucher.total_debit,
                            )}
                            )
                        </div>
                    ) : null}

                    {permissions.can_delete ? (
                        <Form
                            action={urls.destroy}
                            method="delete"
                            className="flex flex-wrap items-end gap-3 border-t p-4"
                        >
                            {({ errors, processing }) => (
                                <>
                                    <div className="min-w-64 flex-1 space-y-1">
                                        <Label htmlFor="delete_remark" required>
                                            Delete Remark
                                        </Label>
                                        <Input
                                            id="delete_remark"
                                            name="delete_remark"
                                            required
                                            placeholder="Reason for deleting Delivery Receipt"
                                        />
                                        {errors.delete_remark ? (
                                            <p className="text-xs text-destructive">
                                                {errors.delete_remark}
                                            </p>
                                        ) : null}
                                    </div>
                                    <Button
                                        type="submit"
                                        variant="destructive"
                                        size="sm"
                                        disabled={processing}
                                    >
                                        Delete Delivery Receipt
                                    </Button>
                                </>
                            )}
                        </Form>
                    ) : null}
                </AppIndexListCard>
            </AppIndexPage>
        </>
    );
}
