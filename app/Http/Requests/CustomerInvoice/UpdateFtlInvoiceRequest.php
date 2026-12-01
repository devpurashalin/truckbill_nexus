<?php

namespace App\Http\Requests\CustomerInvoice;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Unified FTL invoice revision; the Edit Remark is mandatory and audited. Lifecycle restrictions
 * (payments, cancellation, accounting periods) are enforced by `FtlInvoiceService`.
 */
class UpdateFtlInvoiceRequest extends FormRequest
{
    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'lorry_receipt_ids' => ['required', 'array', 'min:1', 'max:500'],
            'lorry_receipt_ids.*' => ['required', 'uuid', 'distinct'],
            'invoice_date' => ['required', 'date_format:Y-m-d'],
            'due_date' => ['nullable', 'date_format:Y-m-d'],
            'remark' => ['nullable', 'string', 'max:500'],
            'edit_remark' => ['required', 'string', 'max:1000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'lorry_receipt_ids.required' => 'Keep at least one Bilty on the invoice.',
            'lorry_receipt_ids.min' => 'Keep at least one Bilty on the invoice.',
            'invoice_date.required' => 'Enter the Invoice Date.',
            'edit_remark.required' => 'Enter the Edit Remark.',
        ];
    }

    /**
     * @return array{lorry_receipt_ids: list<string>, invoice_date: string, due_date: string|null, remark: string|null, edit_remark: string}
     */
    public function payload(): array
    {
        return [
            'lorry_receipt_ids' => array_values(array_map('strval', (array) $this->validated('lorry_receipt_ids'))),
            'invoice_date' => $this->string('invoice_date')->toString(),
            'due_date' => $this->filled('due_date') ? $this->string('due_date')->toString() : null,
            'remark' => $this->filled('remark') ? $this->string('remark')->toString() : null,
            'edit_remark' => $this->string('edit_remark')->toString(),
        ];
    }
}
