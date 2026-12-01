<?php

namespace App\Http\Requests\CustomerInvoice;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Live FTL invoice amounts for a selection; `invoice_id` previews a revision of that invoice.
 */
class PreviewFtlInvoiceRequest extends FormRequest
{
    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'billing_customer_party_id' => ['required', 'uuid'],
            'lorry_receipt_ids' => ['required', 'array', 'min:1', 'max:500'],
            'lorry_receipt_ids.*' => ['required', 'uuid', 'distinct'],
            'invoice_id' => ['nullable', 'uuid'],
        ];
    }

    /**
     * @return list<string>
     */
    public function lorryReceiptIds(): array
    {
        return array_values(array_map('strval', (array) $this->validated('lorry_receipt_ids')));
    }
}
