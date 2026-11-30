import { Head, Link } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { formatAmount, formatQuantity } from '@/lib/display-format';

type Props = {
    company: {
        name: string;
        gstin?: string | null;
        registered_address?: string | null;
        mobile?: string | null;
        logo_url?: string | null;
        signature_url?: string | null;
    };
    branch: { name: string; address?: string | null };
    deliveryReceipt: {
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
        gst_amount: string;
        gst_pay_by: string;
        less_amount: string;
        final_amount: string;
        lr: {
            lr_number: string;
            consignor_name: string | null;
            consignee_name: string | null;
            from_station_name: string | null;
            to_station_name: string | null;
            goods_name: string | null;
            packages: number | null;
        } | null;
    };
    urls: { show: string };
};

export default function PartloadDeliveryReceiptPrint({
    company,
    branch,
    deliveryReceipt,
    urls,
}: Props) {
    return (
        <>
            <Head title={`Print DR ${deliveryReceipt.dr_number}`} />
            <div className="mx-auto max-w-4xl space-y-6 p-6 print:p-0">
                <div className="flex items-center justify-between gap-3 print:hidden">
                    <Button asChild variant="secondary">
                        <Link href={urls.show}>Back</Link>
                    </Button>
                    <Button type="button" onClick={() => window.print()}>
                        Print
                    </Button>
                </div>

                <header className="flex items-start justify-between border-b border-border pb-4">
                    <div className="flex items-start gap-3">
                        {company.logo_url ? (
                            <img
                                src={company.logo_url}
                                alt={`${company.name} logo`}
                                className="max-h-14 max-w-24 object-contain"
                            />
                        ) : null}
                        <div>
                            <p className="text-sm text-muted-foreground">
                                {company.name} · {branch.name}
                            </p>
                            <h1 className="text-2xl font-semibold">
                                DELIVERY RECEIPT {deliveryReceipt.dr_number}
                            </h1>
                        </div>
                    </div>
                    <div className="text-right text-sm">
                        <p>Date: {deliveryReceipt.dr_date}</p>
                        <p>Mode: {deliveryReceipt.payment_mode_label}</p>
                    </div>
                </header>

                <section className="grid gap-2 text-sm md:grid-cols-2">
                    <p>Consignee: {deliveryReceipt.consignee_name ?? '—'}</p>
                    <p>Haste: {deliveryReceipt.haste ?? '—'}</p>
                    {deliveryReceipt.lr ? (
                        <>
                            <p>Bilty No.: {deliveryReceipt.lr.lr_number}</p>
                            <p>
                                Route:{' '}
                                {deliveryReceipt.lr.from_station_name ?? '—'} →{' '}
                                {deliveryReceipt.lr.to_station_name ?? '—'}
                            </p>
                            <p>
                                Goods: {deliveryReceipt.lr.goods_name ?? '—'} (
                                {formatQuantity(
                                    deliveryReceipt.lr.packages ?? 0,
                                )}{' '}
                                pkgs)
                            </p>
                        </>
                    ) : null}
                </section>

                <table className="w-full text-left text-sm">
                    <tbody>
                        <tr className="border-b border-border/60">
                            <td className="py-1.5">Freight</td>
                            <td className="py-1.5 text-right">
                                {formatAmount(deliveryReceipt.freight)}
                            </td>
                        </tr>
                        <tr className="border-b border-border/60">
                            <td className="py-1.5">Handling</td>
                            <td className="py-1.5 text-right">
                                {formatAmount(deliveryReceipt.handling_charge)}
                            </td>
                        </tr>
                        <tr className="border-b border-border/60">
                            <td className="py-1.5">Delivery</td>
                            <td className="py-1.5 text-right">
                                {formatAmount(deliveryReceipt.delivery_charge)}
                            </td>
                        </tr>
                        <tr className="border-b border-border/60">
                            <td className="py-1.5">
                                Stationery / Demurrage / Cartage / Other
                            </td>
                            <td className="py-1.5 text-right">
                                {formatAmount(
                                    Number(deliveryReceipt.stationery_charge) +
                                        Number(deliveryReceipt.demurrage) +
                                        Number(deliveryReceipt.cartage_charge) +
                                        Number(deliveryReceipt.other_charge),
                                )}
                            </td>
                        </tr>
                        <tr className="border-b border-border/60">
                            <td className="py-1.5">
                                GST ({deliveryReceipt.gst_pay_by})
                            </td>
                            <td className="py-1.5 text-right">
                                {formatAmount(deliveryReceipt.gst_amount)}
                            </td>
                        </tr>
                        <tr className="border-b border-border/60">
                            <td className="py-1.5">Less</td>
                            <td className="py-1.5 text-right">
                                {formatAmount(deliveryReceipt.less_amount)}
                            </td>
                        </tr>
                        <tr className="font-semibold">
                            <td className="py-2">Final Amount</td>
                            <td className="py-2 text-right">
                                {formatAmount(deliveryReceipt.final_amount)}
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </>
    );
}
