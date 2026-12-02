<?php

declare(strict_types=1);

namespace App\Http\Controllers\Branch\Concerns;

use App\Domains\Print\Enums\PrintDocumentType;
use App\Domains\Print\PrintTemplateResolver;
use App\Models\Branch;
use App\Models\Company;
use Inertia\Inertia;
use Inertia\Response;

trait ResolvesBranchPrintTemplate
{
    /**
     * @return array{
     *     document_type: string,
     *     template_key: string,
     *     template_name: string,
     *     inertia_page: string,
     *     layout_variant: string|null,
     *     resolution: string
     * }
     */
    protected function resolvedPrintTemplate(
        Company $company,
        Branch $branch,
        PrintDocumentType $documentType,
        ?string $systemDefaultKey = null,
    ): array {
        return app(PrintTemplateResolver::class)->resolve($company, $branch, $documentType, $systemDefaultKey);
    }

    /**
     * @param  array<string, mixed>  $props
     */
    protected function renderPrintPage(
        string $fallbackPage,
        Company $company,
        Branch $branch,
        PrintDocumentType $documentType,
        array $props,
        ?string $systemDefaultKey = null,
    ): Response {
        $printTemplate = $this->resolvedPrintTemplate($company, $branch, $documentType, $systemDefaultKey);
        $page = $printTemplate['inertia_page'] !== '' ? $printTemplate['inertia_page'] : $fallbackPage;

        return Inertia::render($page, [
            ...$props,
            'printTemplate' => $printTemplate,
        ]);
    }
}
