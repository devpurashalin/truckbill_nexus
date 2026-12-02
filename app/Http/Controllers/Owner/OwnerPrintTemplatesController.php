<?php

declare(strict_types=1);

namespace App\Http\Controllers\Owner;

use App\Domains\Company\CompanyAccessService;
use App\Domains\Print\PrintTemplateConfigurationService;
use App\Http\Controllers\Controller;
use App\Http\Controllers\Owner\Concerns\AuthorizesOwnerPanel;
use App\Models\Branch;
use App\Models\Company;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use InvalidArgumentException;

class OwnerPrintTemplatesController extends Controller
{
    use AuthorizesOwnerPanel;

    public function __construct(
        private readonly CompanyAccessService $access,
        private readonly PrintTemplateConfigurationService $templates,
    ) {}

    public function show(Request $request, Company $company): Response
    {
        ['user' => $user] = $this->authorizeOwnerPanel($request, $company, $this->access);

        $branchId = $request->query('branch');
        $branch = null;
        if (is_string($branchId) && $branchId !== '') {
            $branch = Branch::query()
                ->whereKey($branchId)
                ->where('company_id', $company->id)
                ->whereNull('deleted_at')
                ->first();

            if ($branch === null) {
                abort(404);
            }
        }

        $branchOptions = Branch::query()
            ->where('company_id', $company->id)
            ->whereNull('deactivated_at')
            ->whereNull('deleted_at')
            ->orderBy('name')
            ->get(['id', 'name'])
            ->map(fn (Branch $row): array => [
                'id' => $row->id,
                'name' => $row->name,
            ])
            ->values()
            ->all();

        return Inertia::render('owner/print-templates/index', [
            'company' => $this->companyPayload($company),
            'branch' => $branch === null ? null : [
                'id' => $branch->id,
                'name' => $branch->name,
            ],
            'branchOptions' => $branchOptions,
            'documents' => $this->templates->presentCompanyConfiguration($company, $branch),
            'links' => [
                'index' => route('owner.companies.print-templates', ['company' => $company]),
                'store' => route('owner.companies.print-templates.store', ['company' => $company]),
                'reset' => route('owner.companies.print-templates.reset', ['company' => $company]),
                'companies' => route('owner.companies.index'),
            ],
            'canManage' => true,
        ]);
    }

    public function store(Request $request, Company $company): RedirectResponse
    {
        ['user' => $user] = $this->authorizeOwnerPanel($request, $company, $this->access, requireFullScope: true);

        $validated = $request->validate([
            'document_type' => ['required', 'string', 'max:64'],
            'template_key' => ['required', 'string', 'max:64'],
            'branch_id' => ['nullable', 'uuid'],
        ]);

        $branch = null;
        if (isset($validated['branch_id'])) {
            $branch = Branch::query()
                ->whereKey($validated['branch_id'])
                ->where('company_id', $company->id)
                ->first();

            if ($branch === null) {
                throw ValidationException::withMessages(['branch_id' => 'Invalid branch.']);
            }
        }

        try {
            $this->templates->save(
                $user,
                $company,
                $branch,
                $validated['document_type'],
                $validated['template_key'],
            );
        } catch (InvalidArgumentException $e) {
            throw ValidationException::withMessages(['template_key' => $e->getMessage()]);
        }

        return redirect()
            ->route('owner.companies.print-templates', array_filter([
                'company' => $company,
                'branch' => $branch?->id,
            ]))
            ->with('success', 'Print template saved.');
    }

    public function reset(Request $request, Company $company): RedirectResponse
    {
        ['user' => $user] = $this->authorizeOwnerPanel($request, $company, $this->access, requireFullScope: true);

        $validated = $request->validate([
            'document_type' => ['required', 'string', 'max:64'],
            'branch_id' => ['nullable', 'uuid'],
        ]);

        $branch = null;
        if (isset($validated['branch_id'])) {
            $branch = Branch::query()
                ->whereKey($validated['branch_id'])
                ->where('company_id', $company->id)
                ->first();
        }

        $this->templates->reset($user, $company, $branch, $validated['document_type']);

        return redirect()
            ->route('owner.companies.print-templates', array_filter([
                'company' => $company,
                'branch' => $branch?->id,
            ]))
            ->with('success', 'Print template reset to system default.');
    }
}
