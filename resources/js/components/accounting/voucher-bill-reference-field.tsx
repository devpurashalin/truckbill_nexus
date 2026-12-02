import { Label } from '@/components/ui/label';
import { formatDisplayDate } from '@/lib/dates';
import { formatAmount } from '@/lib/display-format';
import type { BrokerPendingInvoiceLookup } from '@/hooks/use-broker-pending-invoices';

const selectClass =
    'h-9 w-full min-w-44 rounded-md border border-input bg-background px-2 text-sm';

type Props = {
    index: number;
    value: string;
    lookup: BrokerPendingInvoiceLookup | undefined;
    onChange: (value: string) => void;
    note?: string;
};

/**
 * Compact bill allocation for one voucher line.
 * Against Reference selects a Broker invoice. On Account sends no invoice.
 * OwnFleet and Partload bills are not listed; their allocation APIs are not on this screen.
 */
export function VoucherBillReferenceField({
    index,
    value,
    lookup,
    onChange,
    note,
}: Props) {
    const hint =
        lookup?.status === 'loading'
            ? 'Loading bills…'
            : lookup?.status === 'error'
              ? 'Could not load bills.'
              : lookup?.status === 'ready' && lookup.invoices.length === 0
                ? 'No open broker invoices.'
                : null;

    return (
        <div className="space-y-1">
            <Label
                htmlFor={`voucher-line-bill-${index}`}
                className="text-xs text-muted-foreground"
            >
                Bill reference
            </Label>
            <select
                id={`voucher-line-bill-${index}`}
                name={value ? `lines[${index}][broker_invoice_id]` : undefined}
                className={selectClass}
                value={value}
                onChange={(event) => onChange(event.target.value)}
            >
                <option value="">On Account</option>
                {(lookup?.invoices ?? []).map((invoice) => (
                    <option key={invoice.id} value={invoice.id}>
                        {`Against ${invoice.invoice_number}`}
                        {invoice.invoice_date
                            ? ` · ${formatDisplayDate(invoice.invoice_date)}`
                            : ''}
                        {` · ${formatAmount(invoice.balance_due)}`}
                    </option>
                ))}
            </select>
            {hint ? (
                <p className="text-xs text-muted-foreground">{hint}</p>
            ) : null}
            {note ? (
                <p className="text-xs text-muted-foreground">{note}</p>
            ) : null}
        </div>
    );
}
