import { ListFilter, Percent } from 'lucide-react';
import { ChangeComparisonTable } from '@/components/form-confirmation/change-comparison-table';
import { ConfirmationBadge } from '@/components/form-confirmation/confirmation-badges';
import { ConfirmationDialog } from '@/components/form-confirmation/confirmation-dialog';
import { FinancialValue } from '@/components/form-confirmation/confirmation-financials';
import {
    ConfirmationEditRemark,
    ConfirmationErrorSummary,
    ConfirmationInfoGrid,
    ConfirmationNotice,
    ConfirmationSection,
} from '@/components/form-confirmation/confirmation-layout';
import type { ChangeReview } from '@/components/form-confirmation/types';

export type TdsRuleReview = {
    name: string;
    code: string;
    ratePercent: string;
    priority: string;
    isActive: boolean;
    logic: string;
    /** Readable "field operator value" lines. */
    conditions: string[];
};

/** TDS rule create (rate, conditions) and edit (changed fields + remark) confirmation (Rules §49 tax master). */
export function TdsRuleConfirmationDialog({
    open,
    onOpenChange,
    rule,
    edit,
    processing,
    errors,
    onConfirm,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    rule: TdsRuleReview;
    /** Edit mode: changed fields and the mandatory audit remark. */
    edit?: { changes: ChangeReview[]; remark: string };
    processing: boolean;
    errors: string[];
    onConfirm: () => void;
}) {
    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            tone={edit ? 'update' : 'create'}
            size="medium"
            title={edit ? 'Confirm TDS Rule Update' : 'Confirm TDS Rule'}
            description={`${rule.name} · ${rule.code}`}
            confirmLabel={edit ? 'Update TDS Rule' : 'Create TDS Rule'}
            processing={processing}
            error={
                errors.length > 0 ? (
                    <ConfirmationErrorSummary
                        subject="The TDS rule"
                        errors={errors}
                    />
                ) : undefined
            }
            onConfirm={onConfirm}
        >
            {edit ? (
                <>
                    {edit.changes.length > 0 ? (
                        <ChangeComparisonTable changes={edit.changes} />
                    ) : (
                        <p className="text-sm text-muted-foreground">
                            No field changes detected.
                        </p>
                    )}
                    <ConfirmationEditRemark remark={edit.remark} />
                </>
            ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                    <ConfirmationSection
                        title="Rate"
                        icon={Percent}
                        tone="financial"
                        aside={
                            <ConfirmationBadge
                                tone={rule.isActive ? 'success' : 'neutral'}
                            >
                                {rule.isActive ? 'Active' : 'Inactive'}
                            </ConfirmationBadge>
                        }
                    >
                        <ConfirmationInfoGrid
                            items={[
                                {
                                    label: 'TDS Rate',
                                    value: (
                                        <FinancialValue
                                            value={rule.ratePercent}
                                            role="tds"
                                            format="percent"
                                        />
                                    ),
                                },
                                { label: 'Priority', value: rule.priority },
                            ]}
                        />
                    </ConfirmationSection>
                    <ConfirmationSection
                        title={`Conditions (${rule.logic})`}
                        icon={ListFilter}
                    >
                        {rule.conditions.length > 0 ? (
                            <ul
                                className="space-y-1 font-mono text-xs"
                                data-testid="tds-rule-conditions"
                            >
                                {rule.conditions.map((condition) => (
                                    <li key={condition}>{condition}</li>
                                ))}
                            </ul>
                        ) : (
                            <p className="text-sm text-muted-foreground">
                                No conditions — matches every payee.
                            </p>
                        )}
                    </ConfirmationSection>
                </div>
            )}
            {rule.isActive ? (
                <ConfirmationNotice
                    tone="warning"
                    items={[
                        'Active rules take part in TDS rate resolution for payees as soon as they are saved.',
                    ]}
                />
            ) : null}
        </ConfirmationDialog>
    );
}
