import { router, useForm } from '@inertiajs/react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

type Channel = 'email' | 'sms' | 'whatsapp';

type TemplateOption = {
    id: string;
    name: string;
    channel: string;
};

type Props = {
    documentLabel: string;
    eventCode: string;
    subjectType: string;
    subjectId: string;
    shareUrl: string;
    consentUrl: string;
    templates: TemplateOption[];
    availableCreditsMicros?: number;
    defaultContact?: { email?: string; mobile?: string };
    dedupeKey: string;
};

export function DocumentShareDialog({
    documentLabel,
    eventCode,
    subjectType,
    subjectId,
    shareUrl,
    consentUrl,
    templates,
    availableCreditsMicros = 0,
    defaultContact,
    dedupeKey,
}: Props) {
    const [open, setOpen] = useState(false);
    const [channel, setChannel] = useState<Channel>('email');
    const form = useForm({
        event_code: eventCode,
        channel,
        template_id: templates.find((row) => row.channel === channel)?.id ?? '',
        subject_type: subjectType,
        subject_id: subjectId,
        to_email: defaultContact?.email ?? '',
        to_mobile: defaultContact?.mobile ?? '',
        message_preview: `Please find the ${documentLabel} attached/shared from TruckBill.`,
        document_label: documentLabel,
        dedupe_key: dedupeKey,
    });

    const channelTemplates = templates.filter((row) => row.channel === channel);
    const requiredCredits = channel === 'email' ? 0 : 1;

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button type="button" variant="outline" size="sm">
                    Share
                </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>Share {documentLabel}</DialogTitle>
                    <DialogDescription>
                        Preview the message, confirm consent, and queue delivery
                        through the configured provider adapter.
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    <div className="grid gap-2">
                        <Label htmlFor="share-channel">Channel</Label>
                        <select
                            id="share-channel"
                            className="h-9 rounded-md border px-2 text-sm"
                            value={channel}
                            onChange={(event) => {
                                const next = event.target.value as Channel;
                                setChannel(next);
                                form.setData('channel', next);
                                form.setData(
                                    'template_id',
                                    templates.find(
                                        (row) => row.channel === next,
                                    )?.id ?? '',
                                );
                            }}
                        >
                            <option value="email">Email</option>
                            <option value="sms">SMS</option>
                            <option value="whatsapp">WhatsApp</option>
                        </select>
                    </div>
                    {channelTemplates.length > 0 ? (
                        <div className="grid gap-2">
                            <Label htmlFor="share-template">Template</Label>
                            <select
                                id="share-template"
                                className="h-9 rounded-md border px-2 text-sm"
                                value={form.data.template_id}
                                onChange={(event) =>
                                    form.setData(
                                        'template_id',
                                        event.target.value,
                                    )
                                }
                            >
                                {channelTemplates.map((row) => (
                                    <option key={row.id} value={row.id}>
                                        {row.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    ) : null}
                    {channel === 'email' ? (
                        <div className="grid gap-2">
                            <Label htmlFor="share-email">Email</Label>
                            <input
                                id="share-email"
                                className="h-9 rounded-md border px-2 text-sm"
                                value={form.data.to_email}
                                onChange={(event) =>
                                    form.setData('to_email', event.target.value)
                                }
                            />
                        </div>
                    ) : (
                        <div className="grid gap-2">
                            <Label htmlFor="share-mobile">Mobile</Label>
                            <input
                                id="share-mobile"
                                className="h-9 rounded-md border px-2 text-sm"
                                value={form.data.to_mobile}
                                onChange={(event) =>
                                    form.setData(
                                        'to_mobile',
                                        event.target.value,
                                    )
                                }
                            />
                        </div>
                    )}
                    <div className="grid gap-2">
                        <Label htmlFor="share-preview">Message preview</Label>
                        <textarea
                            id="share-preview"
                            className="min-h-24 rounded-md border p-2 text-sm"
                            value={form.data.message_preview}
                            onChange={(event) =>
                                form.setData(
                                    'message_preview',
                                    event.target.value,
                                )
                            }
                        />
                    </div>
                    <p className="text-xs text-muted-foreground">
                        Credits: {requiredCredits} required ·{' '}
                        {availableCreditsMicros} available (micros). Document
                        uses the active Print Template resolver output.
                    </p>
                </div>
                <DialogFooter className="gap-2 sm:justify-between">
                    <Button
                        type="button"
                        variant="ghost"
                        onClick={() =>
                            router.post(consentUrl, {
                                subject_type: subjectType,
                                subject_id: subjectId,
                                channel,
                            })
                        }
                    >
                        Record consent
                    </Button>
                    <Button
                        type="button"
                        disabled={form.processing}
                        onClick={() => {
                            form.post(shareUrl, {
                                preserveScroll: true,
                                onSuccess: () => setOpen(false),
                            });
                        }}
                    >
                        Confirm and send
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
