import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type ConfirmationColumn<Row> = {
    key: string;
    header: string;
    /** Figures are right-aligned with tabular numerals. */
    align?: 'left' | 'right';
    render: (row: Row, index: number) => ReactNode;
};

type Props<Row> = {
    columns: ConfirmationColumn<Row>[];
    rows: Row[];
    rowKey: (row: Row, index: number) => string;
    /** Paginate inside the review instead of clipping large record sets. */
    pageSize?: number;
    caption?: string;
    /** Totals row(s) rendered in the table footer. */
    footer?: ReactNode;
    testId?: string;
};

/** Compact review table with optional in-review pagination (Rules §49). */
export function ConfirmationDataTable<Row>({
    columns,
    rows,
    rowKey,
    pageSize,
    caption,
    footer,
    testId,
}: Props<Row>) {
    const [page, setPage] = useState(0);
    const pageCount =
        pageSize && pageSize > 0 ? Math.ceil(rows.length / pageSize) : 1;
    const currentPage = Math.min(page, Math.max(pageCount - 1, 0));
    const offset = pageSize ? currentPage * pageSize : 0;
    const visibleRows = pageSize ? rows.slice(offset, offset + pageSize) : rows;

    return (
        <div className="space-y-2" data-testid={testId}>
            <div className="overflow-x-auto rounded-md border border-border">
                <table className="w-full min-w-[32rem] border-collapse text-left text-sm">
                    {caption ? (
                        <caption className="sr-only">{caption}</caption>
                    ) : null}
                    <thead className="bg-muted/50 text-xs text-muted-foreground">
                        <tr>
                            {columns.map((column) => (
                                <th
                                    key={column.key}
                                    scope="col"
                                    className={cn(
                                        'px-2.5 py-1.5 font-medium whitespace-nowrap',
                                        column.align === 'right' &&
                                            'text-right',
                                    )}
                                >
                                    {column.header}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {visibleRows.map((row, index) => (
                            <tr
                                key={rowKey(row, offset + index)}
                                className="border-t border-border/60"
                            >
                                {columns.map((column) => (
                                    <td
                                        key={column.key}
                                        className={cn(
                                            'px-2.5 py-1.5 align-top break-words',
                                            column.align === 'right' &&
                                                'text-right whitespace-nowrap tabular-nums',
                                        )}
                                    >
                                        {column.render(row, offset + index)}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                    {footer ? (
                        <tfoot className="border-t border-border bg-muted/30 font-semibold">
                            {footer}
                        </tfoot>
                    ) : null}
                </table>
            </div>
            {pageCount > 1 && pageSize ? (
                <nav
                    className="flex items-center justify-between gap-2 text-xs text-muted-foreground"
                    aria-label={`${caption ?? 'Review table'} pages`}
                >
                    <span aria-live="polite">
                        Showing {offset + 1}–
                        {Math.min(offset + pageSize, rows.length)} of{' '}
                        {rows.length}
                    </span>
                    <span className="flex items-center gap-1">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={currentPage === 0}
                            onClick={() => setPage(currentPage - 1)}
                        >
                            <ChevronLeft aria-hidden />
                            Previous
                        </Button>
                        <span className="px-1 tabular-nums">
                            Page {currentPage + 1} of {pageCount}
                        </span>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={currentPage >= pageCount - 1}
                            onClick={() => setPage(currentPage + 1)}
                        >
                            Next
                            <ChevronRight aria-hidden />
                        </Button>
                    </span>
                </nav>
            ) : null}
        </div>
    );
}
