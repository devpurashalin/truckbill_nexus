import { Head, Link } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import {
    formatAmount,
    formatKgAsMt,
    formatQuantity,
} from '@/lib/display-format';

type Props = {
    company: {
        name: string;
        gstin?: string | null;
        registered_address?: string | null;
        mobile?: string | null;
        logo_url?: string | null;
        signature_url?: string | null;
    };
    branch: {
        name: string;
        address?: string | null;
        contact_number?: string | null;
    };
    challan: {
        challan_number: string;
        challan_date: string | null;
        status_label: string;
        from_station_name: string | null;
        to_station_name: string | null;
        vehicle_registration: string | null;
        driver_name: string | null;
        truck_freight: string;
        labour_charge: string;
        kat: string;
        home_delivery_charge: string;
        cash_received: string;
        cash_payment: string;
        to_pay_amount: string;
        paid_amount: string;
        total_packages: string;
        total_weight_kg: string;
        total_amount: string;
        remark: string | null;
        lines: Array<{
            id: string;
            lr_number: string | null;
            billing_customer_name: string | null;
            to_station_name: string | null;
            packages: string;
            weight_kg: string;
            freight_amount: string;
            freight_payment_term: string | null;
        }>;
    };
    urls: { show: string };
};

export default function PartloadChallanPrint({
    company,
    branch,
    challan,
    urls,
}: Props) {
    return (
        <>
            <Head title={`Print Challan ${challan.challan_number}`} />
            <div className="mx-auto max-w-5xl space-y-6 p-6 print:p-0">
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
                                PARTLOAD CHALLAN {challan.challan_number}
                            </h1>
                        </div>
                    </div>
                    <div className="text-right text-sm">
                        <p>Date: {challan.challan_date}</p>
                        <p>Status: {challan.status_label}</p>
                    </div>
                </header>

                <section className="grid gap-2 text-sm md:grid-cols-4">
                    <p>
                        <span className="text-muted-foreground">From:</span>{' '}
                        {challan.from_station_name}
                    </p>
                    <p>
                        <span className="text-muted-foreground">To:</span>{' '}
                        {challan.to_station_name}
                    </p>
                    <p>
                        <span className="text-muted-foreground">Vehicle:</span>{' '}
                        {challan.vehicle_registration}
                    </p>
                    <p>
                        <span className="text-muted-foreground">Driver:</span>{' '}
                        {challan.driver_name ?? '—'}
                    </p>
                </section>

                <table className="w-full text-left text-sm">
                    <thead>
                        <tr className="border-b border-border">
                            <th className="py-2 font-medium">Bilty No.</th>
                            <th className="py-2 font-medium">Customer</th>
                            <th className="py-2 font-medium">Station</th>
                            <th className="py-2 font-medium">Pkgs</th>
                            <th className="py-2 font-medium">Weight</th>
                            <th className="py-2 font-medium">Term</th>
                            <th className="py-2 font-medium">Freight</th>
                        </tr>
                    </thead>
                    <tbody>
                        {challan.lines.map((line) => (
                            <tr
                                key={line.id}
                                className="border-b border-border/60"
                            >
                                <td className="py-2">{line.lr_number}</td>
                                <td className="py-2">
                                    {line.billing_customer_name ?? '—'}
                                </td>
                                <td className="py-2">
                                    {line.to_station_name ?? '—'}
                                </td>
                                <td className="py-2">
                                    {formatQuantity(line.packages)}
                                </td>
                                <td className="py-2">
                                    {formatKgAsMt(line.weight_kg)}
                                </td>
                                <td className="py-2">
                                    {line.freight_payment_term}
                                </td>
                                <td className="py-2">
                                    {formatAmount(line.freight_amount)}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                <section className="grid gap-2 border-t border-border pt-4 text-sm md:grid-cols-4">
                    <p>Packages: {formatQuantity(challan.total_packages)}</p>
                    <p>Weight: {formatKgAsMt(challan.total_weight_kg)}</p>
                    <p>Paid Frt: {formatAmount(challan.paid_amount)}</p>
                    <p>To Pay Frt: {formatAmount(challan.to_pay_amount)}</p>
                    <p>Truck Freight: {formatAmount(challan.truck_freight)}</p>
                    <p>Labour: {formatAmount(challan.labour_charge)}</p>
                    <p>Kat: {formatAmount(challan.kat)}</p>
                    <p>Total Amount: {formatAmount(challan.total_amount)}</p>
                </section>

                <footer className="flex justify-between pt-8 text-xs">
                    <p className="border-t border-border pt-1">
                        Signature of Driver or Truck Owner
                    </p>
                    <p className="border-t border-border pt-1">
                        Authorized Signatory ({company.name})
                    </p>
                </footer>
            </div>
        </>
    );
}
