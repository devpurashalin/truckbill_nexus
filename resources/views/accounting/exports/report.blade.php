<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>{{ $report['title'] }} — TruckBill</title>
    <style>
        :root {
            --tb: #2fb36f;
            --tb-dark: #23965c;
        }

        body {
            margin: 1.5rem;
            color: #111827;
            font-family: "Segoe UI", Roboto, "Helvetica Neue", Helvetica, Arial, sans-serif;
            font-size: 12px;
            line-height: 1.4;
        }

        .brand {
            margin: 0;
            color: var(--tb);
            font-size: 11px;
            font-weight: 700;
            letter-spacing: 0.08em;
            text-transform: uppercase;
        }

        header {
            margin-bottom: 1rem;
            padding-bottom: 0.75rem;
            border-bottom: 3px solid var(--tb);
        }

        h1 {
            margin: 4px 0 0;
            color: var(--tb-dark);
            font-size: 20px;
        }

        .meta {
            margin: 2px 0 0;
            color: #475569;
        }

        table {
            width: 100%;
            border-collapse: collapse;
        }

        thead {
            display: table-header-group;
        }

        th,
        td {
            padding: 6px 8px;
            border-bottom: 1px solid #e5e7eb;
            text-align: left;
            vertical-align: top;
        }

        th {
            background: var(--tb);
            color: #fff;
            font-weight: 650;
        }

        td.num,
        th.num {
            text-align: right;
            font-variant-numeric: tabular-nums;
        }

        tfoot td {
            background: #f8fafc;
            border-top: 2px solid #111827;
            font-weight: 700;
        }

        tr {
            break-inside: avoid;
            page-break-inside: avoid;
        }

        .no-print {
            margin: 0 0 12px;
        }

        button {
            border: 0;
            border-radius: 6px;
            background: var(--tb);
            color: #fff;
            padding: 6px 12px;
            font-weight: 600;
            cursor: pointer;
        }

        @page {
            size: A4 landscape;
            margin: 14mm 10mm 16mm;

            @bottom-center {
                content: "Page " counter(page) " of " counter(pages);
                color: #64748b;
                font-family: "Segoe UI", Roboto, "Helvetica Neue", Helvetica, Arial, sans-serif;
                font-size: 10px;
            }
        }

        @media print {
            .no-print {
                display: none;
            }

            body {
                margin: 0;
            }
        }
    </style>
</head>
<body>
    <p class="no-print">
        <button type="button" onclick="window.print()">Print / Save as PDF</button>
    </p>
    <header>
        <p class="brand">TruckBill</p>
        <h1>{{ $report['title'] }}</h1>
        <p class="meta">{{ $report['company'] }}</p>
        <p class="meta">{{ $report['period'] }}</p>
    </header>
    <table>
        <thead>
            <tr>
                @foreach ($report['columns'] as $column)
                    <th @class(['num' => $column['numeric']])>{{ $column['label'] }}</th>
                @endforeach
            </tr>
        </thead>
        <tbody>
            @forelse ($report['rows'] as $row)
                <tr>
                    @foreach ($report['columns'] as $column)
                        <td @class(['num' => $column['numeric']])>{{ $row[$column['key']] ?? '' }}</td>
                    @endforeach
                </tr>
            @empty
                <tr>
                    <td colspan="{{ count($report['columns']) }}">No rows for this period.</td>
                </tr>
            @endforelse
        </tbody>
        @if ($report['totals'] !== [])
            <tfoot>
                @foreach ($report['totals'] as $total)
                    <tr>
                        @foreach ($report['columns'] as $index => $column)
                            <td @class(['num' => $column['numeric']])>
                                @if ($index === 0 && ! $column['numeric'])
                                    {{ $total['label'] }}
                                @else
                                    {{ $total['values'][$column['key']] ?? '' }}
                                @endif
                            </td>
                        @endforeach
                    </tr>
                @endforeach
            </tfoot>
        @endif
    </table>
</body>
</html>
