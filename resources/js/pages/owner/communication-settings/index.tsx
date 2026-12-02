import { Head, useForm } from '@inertiajs/react';
import { OwnerPageHeader } from '@/components/owner/owner-page-header';
import { Button } from '@/components/ui/button';

type Props = {
    company: { id: string; name: string };
    events: Array<{
        code: string;
        name: string;
        category: string;
        mandatory: boolean;
    }>;
    channels: string[];
    templates: Array<{
        id: string;
        event_code: string;
        channel: string;
        name: string;
    }>;
    preferences: Array<{
        event_code: string;
        channels: Array<{ channel: string; enabled: boolean }>;
    }>;
    credit_balances: Array<{ channel: string; available_micros: number }>;
    recent_deliveries: Array<{
        id: string;
        event_code: string;
        channel: string;
        status: string;
        created_at: string | null;
    }>;
    urls: { save_preferences: string };
};

export default function OwnerCommunicationSettingsIndex({
    company,
    events,
    channels,
    credit_balances,
    recent_deliveries,
    urls,
    preferences,
}: Props) {
    const initialPreferences = events.flatMap((event) =>
        channels.map((channel) => {
            const existing = preferences
                .find((pref) => pref.event_code === event.code)
                ?.channels.find((row) => row.channel === channel);

            return {
                event_code: event.code,
                channel,
                enabled: existing?.enabled ?? !event.mandatory,
            };
        }),
    );

    const form = useForm({ preferences: initialPreferences });

    return (
        <>
            <Head title={`Communication · ${company.name}`} />
            <OwnerPageHeader
                title="Notification & communication settings"
                description={`${company.name} · session-independent company configuration`}
            >
                <section className="grid gap-6 md:grid-cols-2">
                    <div className="space-y-3 rounded-xl border p-4">
                        <h2 className="font-medium">
                            Credit balances (micros)
                        </h2>
                        <ul className="space-y-1 text-sm" role="list">
                            {credit_balances.length === 0 ? (
                                <li className="text-muted-foreground">
                                    No communication credit ledger entries yet.
                                </li>
                            ) : (
                                credit_balances.map((row) => (
                                    <li key={row.channel}>
                                        {row.channel}: {row.available_micros}
                                    </li>
                                ))
                            )}
                        </ul>
                    </div>
                    <div className="space-y-3 rounded-xl border p-4">
                        <h2 className="font-medium">Recent deliveries</h2>
                        <ul className="space-y-1 text-sm" role="list">
                            {recent_deliveries.length === 0 ? (
                                <li className="text-muted-foreground">
                                    No deliveries yet.
                                </li>
                            ) : (
                                recent_deliveries.map((row) => (
                                    <li key={row.id}>
                                        {row.event_code} · {row.channel} ·{' '}
                                        {row.status}
                                    </li>
                                ))
                            )}
                        </ul>
                    </div>
                </section>

                <form
                    className="mt-6 space-y-4 rounded-xl border p-4"
                    onSubmit={(event) => {
                        event.preventDefault();
                        form.post(urls.save_preferences);
                    }}
                >
                    <h2 className="font-medium">Event channel preferences</h2>
                    <p className="text-sm text-muted-foreground">
                        Mandatory security-critical events cannot be disabled in
                        delivery rules enforcement; preferences apply to
                        optional operational notifications.
                    </p>
                    <div className="max-h-80 overflow-auto rounded-md border">
                        <table className="w-full text-sm">
                            <thead className="bg-muted/40 text-left">
                                <tr>
                                    <th className="px-3 py-2">Event</th>
                                    <th className="px-3 py-2">Channel</th>
                                    <th className="px-3 py-2">Enabled</th>
                                </tr>
                            </thead>
                            <tbody>
                                {form.data.preferences.map((row, index) => (
                                    <tr
                                        key={`${row.event_code}-${row.channel}`}
                                        className="border-t"
                                    >
                                        <td className="px-3 py-2">
                                            {row.event_code}
                                        </td>
                                        <td className="px-3 py-2">
                                            {row.channel}
                                        </td>
                                        <td className="px-3 py-2">
                                            <input
                                                type="checkbox"
                                                checked={row.enabled}
                                                onChange={(event) => {
                                                    const next = [
                                                        ...form.data
                                                            .preferences,
                                                    ];
                                                    next[index] = {
                                                        ...row,
                                                        enabled:
                                                            event.target
                                                                .checked,
                                                    };
                                                    form.setData(
                                                        'preferences',
                                                        next,
                                                    );
                                                }}
                                            />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <Button type="submit" disabled={form.processing}>
                        Save preferences
                    </Button>
                </form>
            </OwnerPageHeader>
        </>
    );
}
