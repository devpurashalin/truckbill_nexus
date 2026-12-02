import { Head, Link, router, usePage } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import { ConfirmationInfoGrid } from '@/components/form-confirmation/confirmation-layout';
import { useConfirmationVisit } from '@/components/form-confirmation/use-confirmation-visit';
import { OwnerPageHeader } from '@/components/owner/owner-page-header';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { WorkspaceStatusBadge } from '@/components/workspace-status-badge';
import { cn } from '@/lib/utils';

type TemplateOption = {
    key: string;
    name: string;
    description: string;
    preview_tone: string;
};

type DocumentRow = {
    document_type: string;
    label: string;
    description: string;
    branch_overridable: boolean;
    templates: TemplateOption[];
    resolved: {
        template_key: string;
        template_name: string;
        resolution: string;
    };
};

type Props = {
    company: { id: string; name: string; status: string };
    branch: { id: string; name: string } | null;
    branchOptions: Array<{ id: string; name: string }>;
    documents: DocumentRow[];
    links: {
        index: string;
        store: string;
        reset: string;
        companies: string;
    };
    canManage: boolean;
};

type FlashPageProps = { flash?: { success?: string | null } };

type Pending = {
    document_type: string;
    label: string;
    template_key: string;
    template_name: string;
};

const RESOLUTION_LABEL: Record<string, string> = {
    branch_override: 'Branch override',
    company_default: 'Company default',
    system_default: 'System default',
};

export default function OwnerPrintTemplatesIndex({
    company,
    branch,
    branchOptions,
    documents,
    links,
    canManage,
}: Props) {
    const { flash } = usePage<FlashPageProps>().props;
    const [branchId, setBranchId] = useState(branch?.id ?? '');
    const [pending, setPending] = useState<Pending | null>(null);
    const visit = useConfirmationVisit();

    const branchQuery = useMemo(
        () => (branchId !== '' ? { branch: branchId } : {}),
        [branchId],
    );

    const applyBranch = () => {
        router.get(links.index, branchQuery, {
            preserveState: true,
            replace: true,
        });
    };

    return (
        <>
            <Head title={`Print templates · ${company.name}`} />
            <OwnerPageHeader
                title="Print templates"
                description={`${company.name} · Configure document layouts without a workspace session.`}
                badges={<WorkspaceStatusBadge status={company.status} />}
                actions={
                    <Button asChild variant="outline">
                        <Link href={links.companies}>Companies</Link>
                    </Button>
                }
            >
                {flash?.success ? (
                    <p
                        role="status"
                        className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm"
                    >
                        {flash.success}
                    </p>
                ) : null}

                <form
                    onSubmit={(event) => {
                        event.preventDefault();
                        applyBranch();
                    }}
                    className="mb-6 grid gap-3 rounded-xl border border-border bg-card p-4 md:grid-cols-3"
                >
                    <div className="space-y-2 md:col-span-2">
                        <Label htmlFor="branch">Branch scope</Label>
                        <select
                            id="branch"
                            value={branchId}
                            onChange={(event) =>
                                setBranchId(event.target.value)
                            }
                            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                        >
                            <option value="">
                                Company default (all branches)
                            </option>
                            {branchOptions.map((option) => (
                                <option key={option.id} value={option.id}>
                                    {option.name}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="flex items-end">
                        <Button type="submit" variant="secondary">
                            Apply branch scope
                        </Button>
                    </div>
                </form>

                <div className="grid gap-4">
                    {documents.map((document) => (
                        <article
                            key={document.document_type}
                            className="rounded-xl border border-border bg-card p-4"
                        >
                            <header className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                    <h2 className="text-sm font-semibold">
                                        {document.label}
                                    </h2>
                                    <p className="text-xs text-muted-foreground">
                                        {document.description}
                                    </p>
                                    <p className="mt-1 text-xs">
                                        Resolved:{' '}
                                        <span className="font-medium">
                                            {document.resolved.template_name}
                                        </span>
                                        <span className="text-muted-foreground">
                                            {' '}
                                            ·{' '}
                                            {RESOLUTION_LABEL[
                                                document.resolved.resolution
                                            ] ?? document.resolved.resolution}
                                        </span>
                                    </p>
                                </div>
                                {canManage ? (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() =>
                                            visit.submit(
                                                'post',
                                                links.reset,
                                                {
                                                    document_type:
                                                        document.document_type,
                                                    branch_id:
                                                        branchId || undefined,
                                                },
                                                { preserveScroll: true },
                                            )
                                        }
                                    >
                                        Reset to default
                                    </Button>
                                ) : null}
                            </header>

                            <div className="mt-4 grid gap-3 md:grid-cols-2">
                                {document.templates.map((template) => {
                                    const selected =
                                        template.key ===
                                        document.resolved.template_key;
                                    return (
                                        <button
                                            key={template.key}
                                            type="button"
                                            disabled={!canManage}
                                            onClick={() =>
                                                setPending({
                                                    document_type:
                                                        document.document_type,
                                                    label: document.label,
                                                    template_key: template.key,
                                                    template_name:
                                                        template.name,
                                                })
                                            }
                                            className={cn(
                                                'rounded-lg border p-3 text-left transition',
                                                selected
                                                    ? 'border-primary bg-primary/5'
                                                    : 'border-border hover:border-primary/40',
                                            )}
                                        >
                                            <div
                                                className="mb-2 flex h-16 items-center justify-center rounded-md border border-dashed border-border bg-muted/50 text-[10px] font-medium tracking-wide text-muted-foreground uppercase"
                                                aria-hidden
                                            >
                                                {template.preview_tone}
                                            </div>
                                            <p className="text-sm font-medium">
                                                {template.name}
                                                {selected ? (
                                                    <span className="ml-2 text-xs text-primary">
                                                        Active
                                                    </span>
                                                ) : null}
                                            </p>
                                            <p className="text-xs text-muted-foreground">
                                                {template.description}
                                            </p>
                                        </button>
                                    );
                                })}
                            </div>
                        </article>
                    ))}
                </div>
            </OwnerPageHeader>

            <ConfirmationDialog
                open={pending !== null}
                onOpenChange={(open) => {
                    if (!open) {
                        setPending(null);
                    }
                }}
                tone="status"
                title="Save print template"
                description="Branch override takes precedence over the company default."
                confirmLabel="Save configuration"
                processing={visit.processing}
                onConfirm={() => {
                    if (pending === null) {
                        return;
                    }

                    visit.submit(
                        'post',
                        links.store,
                        {
                            document_type: pending.document_type,
                            template_key: pending.template_key,
                            branch_id: branchId || undefined,
                        },
                        {
                            preserveScroll: true,
                            onSuccess: () => setPending(null),
                        },
                    );
                }}
            >
                {pending ? (
                    <ConfirmationInfoGrid
                        items={[
                            { label: 'Document', value: pending.label },
                            { label: 'Template', value: pending.template_name },
                            {
                                label: 'Scope',
                                value: branchId
                                    ? (branchOptions.find(
                                          (row) => row.id === branchId,
                                      )?.name ?? 'Branch')
                                    : 'Company default',
                            },
                        ]}
                    />
                ) : null}
            </ConfirmationDialog>
        </>
    );
}
