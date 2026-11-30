import { Head, Link } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { formatKgAsMt, formatQuantity } from '@/lib/display-format';

type ReportRow = {
    serial: number;
    lr_number: string;
    private_marka: string;
    nugs: number;
    goods_name: string;
    consignee_name: string;
    weight: number;
};

type StationGroup = {
    station_name: string;
    rows: ReportRow[];
    subtotal: { nugs: number; weight: number };
};

type Props = {
    company: {
        name: string;
        gstin?: string | null;
        registered_address?: string | null;
        mobile?: string | null;
        logo_url?: string | null;
    };
    branch: { name: string };
    printData: {
        from_station_name: string;
        to_station_name: string;
        vehicle_registration: string;
        driver_name: string;
        date: string;
        remark: string | null;
        groups: StationGroup[];
        grand_total: { nugs: number; weight: number };
    };
    urls: { create: string };
};

export default function PartloadLoadingReportPrint({
    company,
    branch,
    printData,
    urls,
}: Props) {
    return (
        <>
            <Head title="Loading Report Print" />
            <div className="mx-auto max-w-5xl space-y-6 p-6 print:p-0">
                <div className="flex items-center justify-between gap-3 print:hidden">
                    <Button asChild variant="secondary">
                        <Link href={urls.create}>Back</Link>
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
                                LOADING REPORT
                            </h1>
                        </div>
                    </div>
                    <div className="text-right text-sm">
                        <p>Date: {printData.date}</p>
                        <p>Vehicle: {printData.vehicle_registration}</p>
                        <p>Driver: {printData.driver_name}</p>
                    </div>
                </header>

                <div className="grid gap-2 text-sm md:grid-cols-3">
                    <p>
                        <span className="text-muted-foreground">From:</span>{' '}
                        {printData.from_station_name}
                    </p>
                    <p>
                        <span className="text-muted-foreground">To:</span>{' '}
                        {printData.to_station_name}
                    </p>
                    {printData.remark ? (
                        <p>
                            <span className="text-muted-foreground">
                                Remark:
                            </span>{' '}
                            {printData.remark}
                        </p>
                    ) : null}
                </div>

                {printData.groups.map((group) => (
                    <section key={group.station_name} className="space-y-2">
                        <h2 className="text-base font-semibold">
                            Station: {group.station_name}
                        </h2>
                        <table className="w-full text-left text-sm">
                            <thead>
                                <tr className="border-b border-border">
                                    <th className="py-1.5 font-medium">#</th>
                                    <th className="py-1.5 font-medium">
                                        Bilty No.
                                    </th>
                                    <th className="py-1.5 font-medium">
                                        Private Marka
                                    </th>
                                    <th className="py-1.5 font-medium">Nugs</th>
                                    <th className="py-1.5 font-medium">
                                        Goods
                                    </th>
                                    <th className="py-1.5 font-medium">
                                        Consignee
                                    </th>
                                    <th className="py-1.5 font-medium">
                                        Weight
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {group.rows.map((row) => (
                                    <tr
                                        key={`${row.lr_number}-${row.serial}`}
                                        className="border-b border-border/60"
                                    >
                                        <td className="py-1.5">{row.serial}</td>
                                        <td className="py-1.5">
                                            {row.lr_number}
                                        </td>
                                        <td className="py-1.5">
                                            {row.private_marka || '—'}
                                        </td>
                                        <td className="py-1.5">
                                            {formatQuantity(row.nugs)}
                                        </td>
                                        <td className="py-1.5">
                                            {row.goods_name}
                                        </td>
                                        <td className="py-1.5">
                                            {row.consignee_name}
                                        </td>
                                        <td className="py-1.5">
                                            {formatKgAsMt(row.weight)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr className="font-semibold">
                                    <td colSpan={3} className="py-1.5">
                                        Station Subtotal
                                    </td>
                                    <td className="py-1.5">
                                        {formatQuantity(group.subtotal.nugs)}
                                    </td>
                                    <td colSpan={2} />
                                    <td className="py-1.5">
                                        {formatKgAsMt(group.subtotal.weight)}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </section>
                ))}

                <footer className="border-t border-border pt-4 text-sm font-semibold">
                    Grand Total — Nugs:{' '}
                    {formatQuantity(printData.grand_total.nugs)} · Weight:{' '}
                    {formatKgAsMt(printData.grand_total.weight)}
                </footer>
            </div>
        </>
    );
}
