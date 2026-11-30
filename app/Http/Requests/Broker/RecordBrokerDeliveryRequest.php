<?php

namespace App\Http\Requests\Broker;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Mark a Bilty Delivered without Memo / POD; the delivery date defaults to today in the company timezone.
 * Branch access and the delivery permission are enforced by the controller and domain service.
 */
class RecordBrokerDeliveryRequest extends FormRequest
{
    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'delivery_date' => ['nullable', 'date'],
            'remarks' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
