import { ChevronDown, FileSpreadsheet, Printer, Sheet } from 'lucide-react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export type AccountingReportExportUrls = {
    excel?: string | null;
    pdf?: string | null;
    tally?: string | null;
};

/**
 * Centralized Export menu: Excel, PDF, and native TallyPrime XLSX (when authorized).
 */
export function AccountingReportExportActions({
    exportUrls,
}: {
    exportUrls: AccountingReportExportUrls;
}) {
    const hasExcel = Boolean(exportUrls.excel);
    const hasPdf = Boolean(exportUrls.pdf);
    const hasTally = Boolean(exportUrls.tally);

    if (!hasExcel && !hasPdf && !hasTally) {
        return null;
    }

    const singleLink =
        [hasExcel, hasPdf, hasTally].filter(Boolean).length === 1;

    if (singleLink) {
        const href =
            exportUrls.tally ?? exportUrls.excel ?? exportUrls.pdf ?? '#';
        const label = exportUrls.tally
            ? 'Export for Tally'
            : exportUrls.excel
              ? 'Excel'
              : 'PDF';
        const Icon = exportUrls.tally
            ? Sheet
            : exportUrls.excel
              ? FileSpreadsheet
              : Printer;

        return (
            <a
                href={href}
                className="app-index-header-btn"
                target={exportUrls.pdf ? '_blank' : undefined}
                rel={exportUrls.pdf ? 'noreferrer' : undefined}
                data-testid="accounting-report-export-single"
            >
                <Icon className="size-3.5" aria-hidden />
                {label}
            </a>
        );
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger className="app-index-header-btn inline-flex items-center gap-1">
                <ChevronDown className="size-3.5" aria-hidden />
                Export
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-44">
                {hasExcel ? (
                    <DropdownMenuItem asChild>
                        <a
                            href={exportUrls.excel!}
                            data-testid="accounting-report-export-excel"
                        >
                            <FileSpreadsheet className="size-3.5" aria-hidden />
                            Export to Excel
                        </a>
                    </DropdownMenuItem>
                ) : null}
                {hasPdf ? (
                    <DropdownMenuItem asChild>
                        <a
                            href={exportUrls.pdf!}
                            target="_blank"
                            rel="noreferrer"
                            data-testid="accounting-report-export-pdf"
                        >
                            <Printer className="size-3.5" aria-hidden />
                            Export to PDF
                        </a>
                    </DropdownMenuItem>
                ) : null}
                {hasTally ? (
                    <DropdownMenuItem asChild>
                        <a
                            href={exportUrls.tally!}
                            data-testid="accounting-report-export-tally"
                        >
                            <Sheet className="size-3.5" aria-hidden />
                            Export for Tally
                        </a>
                    </DropdownMenuItem>
                ) : null}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
