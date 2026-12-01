<?php

namespace App\Http\Requests\Broker;

use App\Domains\Rbac\PermissionAuthorizer;
use App\Domains\Rbac\PermissionCodes;
use App\Models\Branch;
use App\Models\Company;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Broker delivery mutations (Mark as Delivered, Memo / POD). The delivery permission is checked
 * before validation so an unauthorized user receives 403 instead of field errors; branch access
 * and tenant ownership are still enforced by the controller and domain service.
 */
abstract class BrokerDeliveryManageRequest extends FormRequest
{
    public function authorize(PermissionAuthorizer $authorizer): bool
    {
        $user = $this->user();
        $company = $this->route('company');
        $branch = $this->route('branch');

        return $user instanceof User
            && $company instanceof Company
            && $branch instanceof Branch
            && $authorizer->allowsCustomer($user, PermissionCodes::BROKER_DELIVERY_MANAGE, $company, $branch);
    }

    protected function failedAuthorization(): never
    {
        throw new AuthorizationException('Not authorized for Broker delivery operation.');
    }
}
