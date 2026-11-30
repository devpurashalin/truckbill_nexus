<?php

namespace App\Http\Requests\Broker;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Memo / POD assignment for selected Bilties; `mark_delivered` also delivers them atomically.
 * Branch access and the delivery permission are enforced by the controller and domain service.
 */
class AssignMemoPodRequest extends FormRequest
{
    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'lorry_receipt_ids' => ['required', 'array', 'min:1', 'max:100'],
            'lorry_receipt_ids.*' => ['required', 'uuid', 'distinct'],
            'memo_number' => ['required', 'string', 'max:64'],
            'memo_date' => ['nullable', 'date'],
            'pod_document' => ['nullable', 'file', 'max:2048', 'mimes:pdf,jpg,jpeg,png,webp'],
            'mark_delivered' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'memo_number.required' => 'Enter the Memo / POD number.',
        ];
    }
}
