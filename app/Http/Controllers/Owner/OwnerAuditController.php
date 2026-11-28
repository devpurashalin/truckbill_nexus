<?php

namespace App\Http\Controllers\Owner;

use App\Domains\Company\CompanyAccessService;
use App\Http\Controllers\Controller;
use App\Http\Controllers\Owner\Concerns\AuthorizesOwnerPanel;
use App\Models\Company;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * Read-only company audit viewer for Owners (append-only AuditEntry store).
 */
class OwnerAuditController extends Controller
{
    use AuthorizesOwnerPanel;

    public function __construct(
        private readonly CompanyAccessService $access,
    ) {}

    public function __invoke(Request $request, Company $company): RedirectResponse
    {
        $this->authorizeOwnerPanel($request, $company, $this->access);

        $params = ['company' => $company->id];
        if (is_string($request->query('q')) && trim($request->query('q')) !== '') {
            $params['q'] = trim($request->query('q'));
        }
        if (is_string($request->query('lr_number')) && trim($request->query('lr_number')) !== '') {
            $params['lr_number'] = trim($request->query('lr_number'));
        }

        return redirect()->route('owner.audit.all', $params);
    }
}
