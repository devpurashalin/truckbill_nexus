<?php

namespace App\Http\Controllers\Owner;

use App\Domains\Company\OwnerGlobalPanelService;
use App\Http\Controllers\Controller;
use App\Models\BrokerInvoice;
use App\Models\Company;
use App\Models\LorryHire;
use App\Models\LorryReceipt;
use App\Models\TransporterVoucher;
use App\Models\User;
use App\Support\Audit\AuditEntry;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Cross-company audit feed for Customer Owners (read-only aggregation).
 */
class OwnerGlobalAuditController extends Controller
{
    public function __construct(
        private readonly OwnerGlobalPanelService $panel,
    ) {}

    public function __invoke(Request $request): Response
    {
        /** @var User $user */
        $user = $request->user();
        $this->panel->assertOwnsAtLeastOneCompany($user);

        $companyId = $request->query('company');
        $companyId = is_string($companyId) && trim($companyId) !== '' ? trim($companyId) : null;
        $search = is_string($request->query('q')) ? trim($request->query('q')) : '';
        $lrNumber = is_string($request->query('lr_number')) ? trim($request->query('lr_number')) : '';

        $paginator = $this->panel->paginateOwnedAuditEntries($user, $companyId, 25, $search, $lrNumber);
        $companies = Company::query()
            ->where('owner_user_id', $user->id)
            ->whereNull('deleted_at')
            ->get(['id', 'name']);
        $names = $this->panel->companyNameMap($companies);
        $context = $this->loadSubjectContext($paginator->getCollection()->all());

        return Inertia::render('owner/audit/all', [
            'filters' => [
                'company' => $companyId ?? '',
                'q' => $search,
                'lr_number' => $lrNumber,
            ],
            'companyOptions' => $this->panel->ownedCompanyFilterOptions($user),
            'entries' => [
                'data' => $paginator->getCollection()->map(function (AuditEntry $entry) use ($names, $context): array {
                    $presented = $this->presentEntry($entry, $context);

                    return [
                        'id' => $entry->id,
                        'uuid' => $entry->uuid,
                        'action' => $entry->action,
                        'subject_type' => class_basename($entry->subject_type),
                        'subject_id' => $entry->subject_id,
                        'subject_label' => $presented['subject_label'],
                        'summary' => $presented['summary'],
                        'changed_fields' => $presented['changed_fields'],
                        'remark' => $entry->remark ?? $entry->cancellation_reason,
                        'created_at' => $entry->created_at->toIso8601String(),
                        'company' => [
                            'id' => $entry->company_id,
                            'name' => $names[$entry->company_id] ?? '—',
                        ],
                        'company_audit_url' => route('owner.audit.all', ['company' => $entry->company_id]),
                    ];
                })->values(),
                'links' => $paginator->linkCollection()->toArray(),
                'meta' => [
                    'current_page' => $paginator->currentPage(),
                    'last_page' => $paginator->lastPage(),
                    'total' => $paginator->total(),
                ],
            ],
            'links' => [
                'index' => route('owner.audit.all'),
                'companies' => route('owner.companies.index'),
            ],
        ]);
    }

    /**
     * @param  array<int, AuditEntry>  $entries
     * @return array{
     *     lrs: array<string, LorryReceipt>,
     *     hires: array<string, LorryHire>,
     *     vouchers: array<string, TransporterVoucher>,
     *     invoices: array<string, BrokerInvoice>
     * }
     */
    private function loadSubjectContext(array $entries): array
    {
        $lrIds = [];
        $hireIds = [];
        $voucherIds = [];
        $invoiceIds = [];
        $companyIds = array_values(array_unique(array_map(
            fn (AuditEntry $entry): string => (string) $entry->company_id,
            $entries,
        )));

        foreach ($entries as $entry) {
            if (! Str::isUuid($entry->subject_id)) {
                continue;
            }
            $base = class_basename($entry->subject_type);
            if ($base === 'LorryReceipt' || $entry->subject_type === 'lorry_receipt') {
                $lrIds[] = $entry->subject_id;
            } elseif (in_array($base, ['LorryHire'], true) || in_array($entry->subject_type, ['lorry_hire', 'freight_booking'], true)) {
                $hireIds[] = $entry->subject_id;
            } elseif (in_array($base, ['TransporterVoucher'], true) || in_array($entry->subject_type, ['transporter_voucher', 'voucher_payment'], true)) {
                $voucherIds[] = $entry->subject_id;
            } elseif ($base === 'BrokerInvoice') {
                $invoiceIds[] = $entry->subject_id;
            }
        }

        $vouchers = $voucherIds === []
            ? []
            : TransporterVoucher::withTrashed()
                ->whereIn('company_id', $companyIds)
                ->whereIn('id', array_unique($voucherIds))
                ->get()->keyBy('id')->all();

        foreach ($vouchers as $voucher) {
            if (Str::isUuid($voucher->lorry_hire_id)) {
                $hireIds[] = $voucher->lorry_hire_id;
            }
        }

        $hires = $hireIds === []
            ? []
            : LorryHire::withTrashed()
                ->whereIn('company_id', $companyIds)
                ->whereIn('id', array_unique($hireIds))
                ->get()->keyBy('id')->all();

        foreach ($hires as $hire) {
            if (Str::isUuid($hire->lorry_receipt_id)) {
                $lrIds[] = $hire->lorry_receipt_id;
            }
        }

        $lrs = $lrIds === []
            ? []
            : LorryReceipt::withTrashed()
                ->whereIn('company_id', $companyIds)
                ->whereIn('id', array_unique($lrIds))
                ->get()->keyBy('id')->all();

        $invoices = $invoiceIds === []
            ? []
            : BrokerInvoice::withTrashed()
                ->whereIn('company_id', $companyIds)
                ->whereIn('id', array_unique($invoiceIds))
                ->get()->keyBy('id')->all();

        return [
            'lrs' => $lrs,
            'hires' => $hires,
            'vouchers' => $vouchers,
            'invoices' => $invoices,
        ];
    }

    /**
     * @param  array{
     *     lrs: array<string, LorryReceipt>,
     *     hires: array<string, LorryHire>,
     *     vouchers: array<string, TransporterVoucher>,
     *     invoices: array<string, BrokerInvoice>
     * }  $context
     * @return array{subject_label: string, summary: string, changed_fields: list<string>}
     */
    private function presentEntry(AuditEntry $entry, array $context): array
    {
        $base = class_basename($entry->subject_type);
        $before = is_array($entry->before) ? $entry->before : [];
        $after = is_array($entry->after) ? $entry->after : [];
        $changedFields = [];

        foreach (array_unique(array_merge(array_keys($before), array_keys($after))) as $key) {
            if (($before[$key] ?? null) !== ($after[$key] ?? null)) {
                $changedFields[] = (string) $key;
            }
        }

        $subjectLabel = $base;
        $recordName = $entry->subject_id;
        $lrRef = null;

        if ($base === 'LorryReceipt' || $entry->subject_type === 'lorry_receipt') {
            $subjectLabel = 'Bilty (Lorry Receipt)';
            $lr = $context['lrs'][$entry->subject_id] ?? null;
            $num = $lr !== null ? $lr->lr_number : ($after['lr_number'] ?? $before['lr_number'] ?? null);
            $recordName = is_string($num) && $num !== '' ? 'LR '.$num : $recordName;
        } elseif ($base === 'LorryHire' || in_array($entry->subject_type, ['lorry_hire', 'freight_booking'], true)) {
            $subjectLabel = 'Lorry Hire';
            $hire = $context['hires'][$entry->subject_id] ?? null;
            $num = $hire !== null ? $hire->hire_number : ($after['hire_number'] ?? $before['hire_number'] ?? null);
            $lr = $hire !== null ? ($context['lrs'][$hire->lorry_receipt_id] ?? null) : null;
            $lrRef = $lr?->lr_number;
            $recordName = is_string($num) && $num !== '' ? $num : $recordName;
        } elseif ($base === 'TransporterVoucher' || in_array($entry->subject_type, ['transporter_voucher', 'voucher_payment'], true)) {
            $subjectLabel = 'Voucher Payment';
            $voucher = $context['vouchers'][$entry->subject_id] ?? null;
            $num = $voucher !== null ? $voucher->voucher_number : ($after['voucher_number'] ?? $before['voucher_number'] ?? null);
            $hire = $voucher !== null ? ($context['hires'][$voucher->lorry_hire_id] ?? null) : null;
            $lr = $hire !== null ? ($context['lrs'][$hire->lorry_receipt_id] ?? null) : null;
            $lrRef = $lr?->lr_number;
            $recordName = is_string($num) && $num !== '' ? $num : $recordName;
        } elseif ($base === 'BrokerInvoice') {
            $subjectLabel = 'Broker Invoice';
            $invoice = $context['invoices'][$entry->subject_id] ?? null;
            $num = $invoice !== null ? $invoice->invoice_number : ($after['invoice_number'] ?? $before['invoice_number'] ?? null);
            $recordName = is_string($num) && $num !== '' ? $num : $recordName;
        }

        $verb = match ($entry->action) {
            'created' => 'created',
            'updated' => 'updated',
            'deleted', 'soft_deleted' => 'deleted',
            'cancelled' => 'cancelled',
            default => str_replace('_', ' ', $entry->action),
        };

        $summary = trim(sprintf(
            '%s %s was %s%s.',
            $subjectLabel,
            $recordName !== '' ? $recordName : 'record',
            $verb,
            $lrRef !== null ? ' for LR '.$lrRef : '',
        ));

        return [
            'subject_label' => $subjectLabel,
            'summary' => $summary,
            'changed_fields' => $changedFields,
        ];
    }
}
