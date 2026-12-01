<?php

declare(strict_types=1);

namespace App\Domains\CustomerInvoice\Ftl;

use App\Domains\Numbering\DocumentNumberAllocator;
use App\Domains\Numbering\Enums\DocumentNumberScopeType;
use App\Domains\Numbering\Enums\DocumentNumberType;
use App\Domains\Numbering\Exceptions\DocumentNumberConflictException;
use App\Models\BrokerInvoice;
use App\Models\Company;
use App\Models\DocumentNumberSequence;
use Illuminate\Validation\ValidationException;

/**
 * FTL invoice numbers: the company-wide Customer Invoice sequence suggests the next Auto number;
 * an edited number is reserved as a Manual number (Rules §10 "Separate Auto/Manual numbering").
 *
 * Uniqueness is enforced by the document-number allocation and the active invoice-number unique
 * indexes; the checks here only give a friendly message before those constraints fire.
 */
final class FtlInvoiceNumbering
{
    private const DOCUMENT_TYPE = DocumentNumberType::BrokerInvoice;

    private const MAX_LENGTH = 64;

    public function __construct(
        private readonly DocumentNumberAllocator $allocator = new DocumentNumberAllocator,
    ) {}

    /** Next Auto number; nothing is reserved until the invoice is created. */
    public function suggestedNumber(Company $company): string
    {
        $next = DocumentNumberSequence::query()
            ->where('company_id', $company->id)
            ->where('document_type', self::DOCUMENT_TYPE->value)
            ->where('scope_type', DocumentNumberScopeType::Company->value)
            ->whereNull('branch_id')
            ->value('next_value');

        return (string) ($next ?? 1);
    }

    /**
     * Reserve the invoice number inside the creating transaction.
     *
     * The unchanged suggestion takes the next Auto number; if another invoice took it meanwhile the
     * creation is rejected so the confirmed number is always the persisted number.
     */
    public function reserve(Company $company, string $requested, string $suggested, string $invoiceId): string
    {
        $requested = trim($requested);

        if ($requested === '' || $requested === trim($suggested)) {
            return $this->reserveAuto($company, $requested === '' ? null : $requested, $invoiceId);
        }

        $this->assertManualNumberAvailable($company, $requested);

        try {
            $this->allocator->allocateManual(
                companyId: $company->id,
                documentType: self::DOCUMENT_TYPE,
                scopeType: DocumentNumberScopeType::Company,
                number: $requested,
                allocatedToId: $invoiceId,
                allocatedToType: BrokerInvoice::class,
            );
        } catch (DocumentNumberConflictException) {
            throw $this->duplicateNumber($requested);
        }

        return $requested;
    }

    public function assertManualNumberAvailable(Company $company, string $number): void
    {
        if (mb_strlen($number) > self::MAX_LENGTH) {
            throw ValidationException::withMessages([
                'invoice_number' => 'Invoice Number may not exceed '.self::MAX_LENGTH.' characters.',
            ]);
        }

        if (! preg_match('/^[A-Za-z0-9\-\/_. ]+$/', $number)) {
            throw ValidationException::withMessages([
                'invoice_number' => 'Invoice Number may contain only letters, numbers, spaces and - / _ .',
            ]);
        }

        $nextAuto = (int) $this->suggestedNumber($company);
        if (ctype_digit($number) && (int) $number >= $nextAuto) {
            throw ValidationException::withMessages([
                'invoice_number' => 'Numbers from '.$nextAuto.' onward are reserved for automatic numbering. Keep the suggested number or use a different format.',
            ]);
        }

        $used = BrokerInvoice::query()
            ->where('company_id', $company->id)
            ->whereNull('deleted_at')
            ->where(fn ($query) => $query->where('invoice_number', $number)->orWhere('manual_invoice_number', $number))
            ->exists();

        if ($used) {
            throw $this->duplicateNumber($number);
        }
    }

    public function duplicateNumber(string $number): ValidationException
    {
        return ValidationException::withMessages([
            'invoice_number' => 'Invoice Number '.$number.' is already used in this company.',
        ]);
    }

    private function reserveAuto(Company $company, ?string $expected, string $invoiceId): string
    {
        try {
            $allocated = $this->allocator->allocateNext(
                companyId: $company->id,
                documentType: self::DOCUMENT_TYPE,
                scopeType: DocumentNumberScopeType::Company,
                allocatedToId: $invoiceId,
                allocatedToType: BrokerInvoice::class,
            )['number'];
        } catch (DocumentNumberConflictException) {
            throw $this->duplicateNumber($expected ?? $this->suggestedNumber($company));
        }

        if ($expected !== null && $allocated !== $expected) {
            throw ValidationException::withMessages([
                'invoice_number' => 'Invoice Number '.$expected.' was just used by another invoice. The next available number is '.$allocated.'. Review and confirm again.',
            ]);
        }

        return $allocated;
    }
}
