<?php

namespace App\Http\Requests\Broker;

use Illuminate\Contracts\Validation\ValidationRule;

/**
 * Mark a Bilty Delivered without Memo / POD; the delivery date defaults to today in the company timezone.
 */
class RecordBrokerDeliveryRequest extends BrokerDeliveryManageRequest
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
