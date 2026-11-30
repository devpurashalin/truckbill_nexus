import { Head, Link } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import {
    formatAmount,
    formatKgAsMt,
    formatQuantity,
} from '@/lib/display-format';

type ChildLine = {
    id: string;
    challan_number: string | null;
    to_station_name: string | null;
    paid_amount: string;
    to_pay_amount: string;
    labour_charge: string;
    kat: string;
    home_delivery_charge: string;
    crossing_freight: string;
    truck_freight: string;
    total_amount: string;
};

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
    mainChallan: {
        main_challan_number: string;
        main_challan_date: string | null;
        status_label: string;
        from_station_name: string | null;
        to_station_name: string | null;
        vehicle_registration: string | null;
        driver_name: string | null;
        truck_freight: string;
        labour_charge: string;
        kat: string;
        home_delivery_charge: string;
        other_charge: string;
        cash_received: string;
        cash_paid: string;
        to_pay_amount: string;
        paid_amount: string;
        total_packages: string;
        total_weight_kg: string;
        total_amount: string;
        to_account_party_name?: string | null;
        dr_cr_label?: string | null;
        net_settlement_amount?: string | null;
        remark: string | null;
        lines: ChildLine[];
    };
    urls: { show: string };
};

export default function PartloadMainChallanPrint({
    company,
    branch,
    mainChallan,
    urls,
}: Props) {
    return (
        <>
            <Head
                title={`Print Main Challan ${mainChallan.main_challan_number}`}
            />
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
                                MAIN CHALLAN
                            </h1>
                            <p className="text-sm font-medium">
                                Main Challan No:{' '}
                                {mainChallan.main_challan_number}
                            </p>
                        </div>
                    </div>
                    <div className="text-right text-sm">
                        <p>Date: {mainChallan.main_challan_date}</p>
                        <p>Status: {mainChallan.status_label}</p>
                    </div>
                </header>

                <section className="grid gap-2 text-sm md:grid-cols-4">
                    <p>From: {mainChallan.from_station_name}</p>
                    <p>To: {mainChallan.to_station_name}</p>
                    <p>Vehicle: {mainChallan.vehicle_registration}</p>
                    <p>Driver: {mainChallan.driver_name ?? '—'}</p>
                </section>

                <table className="w-full text-left text-sm">
                    <thead>
                        <tr className="border-b border-border">
                            <th className="py-2 font-medium">Challan No.</th>
                            <th className="py-2 font-medium">To Station</th>
                            <th className="py-2 font-medium">Paid Frt</th>
                            <th className="py-2 font-medium">To Pay Frt</th>
                            <th className="py-2 font-medium">Lab/Cro</th>
                            <th className="py-2 font-medium">Kat/HD</th>
                            <th className="py-2 font-medium">
                                Balance Freight
                            </th>
                            <th className="py-2 font-medium">
                                Total Booking Freight
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {mainChallan.lines.map((line) => {
                            const labCro =
                                Number(line.labour_charge) +
                                Number(line.crossing_freight);
                            const katHd =
                                Number(line.kat) +
                                Number(line.home_delivery_charge);
                            const totalBooking =
                                Number(line.paid_amount) +
                                Number(line.to_pay_amount);

                            return (
                                <tr
                                    key={line.id}
                                    className="border-b border-border/60"
                                >
                                    <td className="py-2">
                                        {line.challan_number}
                                    </td>
                                    <td className="py-2">
                                        {line.to_station_name ?? '—'}
                                    </td>
                                    <td className="py-2">
                                        {formatAmount(line.paid_amount)}
                                    </td>
                                    <td className="py-2">
                                        {formatAmount(line.to_pay_amount)}
                                    </td>
                                    <td className="py-2">
                                        {formatAmount(labCro)}
                                    </td>
                                    <td className="py-2">
                                        {formatAmount(katHd)}
                                    </td>
                                    <td className="py-2">
                                        {formatAmount(line.to_pay_amount)}
                                    </td>
                                    <td className="py-2">
                                        {formatAmount(totalBooking)}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>

                <section className="grid gap-2 border-t border-border pt-4 text-sm md:grid-cols-3">
                    <p>
                        Total Packages:{' '}
                        {formatQuantity(mainChallan.total_packages)}
                    </p>
                    <p>
                        Total Weight:{' '}
                        {formatKgAsMt(mainChallan.total_weight_kg)}
                    </p>
                    <p>
                        Truck Freight: {formatAmount(mainChallan.truck_freight)}
                    </p>
                    <p>Paid Freight: {formatAmount(mainChallan.paid_amount)}</p>
                    <p>
                        To Pay Freight:{' '}
                        {formatAmount(mainChallan.to_pay_amount)}
                    </p>
                    <p>
                        Total Amount: {formatAmount(mainChallan.total_amount)}
                    </p>
                    {mainChallan.to_account_party_name ? (
                        <p className="md:col-span-3">
                            To Account ({mainChallan.to_account_party_name}):{' '}
                            {formatAmount(mainChallan.net_settlement_amount)}{' '}
                            {mainChallan.dr_cr_label}
                        </p>
                    ) : null}
                </section>

                <footer className="flex justify-between pt-10 text-xs">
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
