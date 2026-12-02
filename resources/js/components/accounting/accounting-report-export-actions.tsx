import { FileSpreadsheet, Printer } from 'lucide-react';

export type AccountingReportExportUrls = {
    excel: string;
    pdf: string;
};

/**
 * Excel download and print-HTML (Save as PDF) links.
 * The server builds both URLs with the filters currently applied to the report.
 */
export function AccountingReportExportActions({
    exportUrls,
}: {
    exportUrls: AccountingReportExportUrls;
}) {
    return (
        <>
            <a
                href={exportUrls.excel}
                className="app-index-header-btn"
                data-testid="accounting-report-export-excel"
            >
                <FileSpreadsheet className="size-3.5" aria-hidden />
                Excel
            </a>
            <a
                href={exportUrls.pdf}
                className="app-index-header-btn"
                target="_blank"
                rel="noreferrer"
                data-testid="accounting-report-export-pdf"
            >
                <Printer className="size-3.5" aria-hidden />
                PDF
            </a>
        </>
    );
}
