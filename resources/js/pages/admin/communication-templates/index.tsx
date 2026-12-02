import { Head } from '@inertiajs/react';
import { PageShell } from '@/components/page-shell';

type TemplateRow = {
    id: string;
    event_code: string;
    channel: string;
    name: string;
    language: string;
    subject: string | null;
    body: string;
    variables: string[];
    approval_status: string;
    version: number;
    is_active: boolean;
};

type Props = {
    canManage: boolean;
    templates: TemplateRow[];
    events: Array<{
        code: string;
        name: string;
        category: string;
        is_active: boolean;
    }>;
    channels: string[];
};

export default function CommunicationTemplatesIndex({
    templates,
    events,
}: Props) {
    return (
        <PageShell
            title="Communication templates"
            description="Internal Admin · system templates per event and channel"
        >
            <Head title="Communication templates" />
            <section className="space-y-4">
                <p className="text-sm text-muted-foreground">
                    {events.length} active events · {templates.length} templates
                </p>
                <ul className="divide-y rounded-xl border" role="list">
                    {templates.map((row) => (
                        <li
                            key={row.id}
                            className="space-y-1 px-4 py-3 text-sm"
                        >
                            <p className="font-medium">
                                {row.name}{' '}
                                <span className="text-muted-foreground">
                                    ({row.event_code} · {row.channel})
                                </span>
                            </p>
                            <p className="line-clamp-2 text-xs text-muted-foreground">
                                {row.body}
                            </p>
                        </li>
                    ))}
                </ul>
            </section>
        </PageShell>
    );
}
