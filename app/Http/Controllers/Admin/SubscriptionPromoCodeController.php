<?php

namespace App\Http\Controllers\Admin;

use App\Domains\Rbac\InternalAuthorization;
use App\Domains\Rbac\PermissionCodes;
use App\Domains\Subscription\Catalogue\SubscriptionPromoCodeService;
use App\Domains\Subscription\Enums\SubscriptionModule;
use App\Http\Controllers\Controller;
use App\Models\SubscriptionPromoCode;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Internal Admin management of promotional subscription discount codes.
 */
class SubscriptionPromoCodeController extends Controller
{
    /** @var list<string> */
    public const VIEW_PERMISSIONS = [
        PermissionCodes::INTERNAL_SUBSCRIPTION_PROMOS_VIEW,
        PermissionCodes::INTERNAL_SUBSCRIPTION_PROMOS_MANAGE,
    ];

    public function __construct(
        private readonly SubscriptionPromoCodeService $promoCodes = new SubscriptionPromoCodeService,
        private readonly InternalAuthorization $internalAuth = new InternalAuthorization,
    ) {}

    public function index(Request $request): Response
    {
        $actor = $this->internalAuth->authorizeAnyOrAbort($request, self::VIEW_PERMISSIONS);
        $canManage = $this->internalAuth->allows($actor, PermissionCodes::INTERNAL_SUBSCRIPTION_PROMOS_MANAGE);

        $search = trim((string) $request->query('search', ''));
        $status = (string) $request->query('status', 'all');
        if (! in_array($status, ['all', 'active', 'inactive'], true)) {
            $status = 'all';
        }

        $items = $this->promoCodes->list($search, $status);

        return Inertia::render('admin/subscription-promo-codes', [
            'canManage' => $canManage,
            'promoCodes' => $items->map(fn (SubscriptionPromoCode $promo): array => [
                'id' => $promo->id,
                'code' => $promo->code,
                'discount_type' => $promo->discount_type,
                'discount_value' => (string) $promo->discount_value,
                'extra_months' => (int) $promo->extra_months,
                'applicable_modules' => $promo->applicable_modules,
                'starts_on' => $promo->starts_on->toDateString(),
                'ends_on' => $promo->ends_on?->toDateString(),
                'max_uses' => $promo->max_uses,
                'uses_count' => (int) $promo->uses_count,
                'is_active' => (bool) $promo->is_active,
                'created_by' => $promo->createdBy?->name,
                'update_url' => $canManage ? route('admin.subscription-promo-codes.update', $promo) : null,
                'delete_url' => $canManage ? route('admin.subscription-promo-codes.destroy', $promo) : null,
            ])->values()->all(),
            'modules' => array_map(fn (SubscriptionModule $m): array => [
                'value' => $m->value,
                'label' => SubscriptionCatalogueController::moduleLabel($m->value),
            ], SubscriptionModule::cases()),
            'discountTypes' => [
                ['value' => SubscriptionPromoCode::TYPE_PERCENTAGE, 'label' => 'Percentage (%)'],
                ['value' => SubscriptionPromoCode::TYPE_FIXED, 'label' => 'Fixed Amount (₹)'],
                ['value' => SubscriptionPromoCode::TYPE_EXTRA_MONTHS, 'label' => 'Extra Months'],
            ],
            'filters' => [
                'search' => $search,
                'status' => $status,
            ],
            'links' => [
                'index' => route('admin.subscription-promo-codes.index'),
                'store' => $canManage ? route('admin.subscription-promo-codes.store') : null,
                'catalogue' => route('admin.subscription-catalogue'),
                'calculator' => route('admin.subscription-calculator'),
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $actor = $this->internalAuth->authorizeOrAbort($request, PermissionCodes::INTERNAL_SUBSCRIPTION_PROMOS_MANAGE);
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:64'],
            'discount_type' => ['required', Rule::in(SubscriptionPromoCode::DISCOUNT_TYPES)],
            'discount_value' => ['nullable', 'numeric', 'min:0'],
            'extra_months' => ['nullable', 'integer', 'min:0', 'max:24'],
            'applicable_modules' => ['required', 'array', 'min:1'],
            'applicable_modules.*' => ['required', 'string', Rule::enum(SubscriptionModule::class)],
            'starts_on' => ['required', 'date'],
            'ends_on' => ['nullable', 'date', 'after_or_equal:starts_on'],
            'max_uses' => ['nullable', 'integer', 'min:1'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $this->promoCodes->create($actor, $validated);

        return back()->with('success', 'Promo code created.');
    }

    public function update(Request $request, SubscriptionPromoCode $promoCode): RedirectResponse
    {
        $actor = $this->internalAuth->authorizeOrAbort($request, PermissionCodes::INTERNAL_SUBSCRIPTION_PROMOS_MANAGE);
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:64'],
            'discount_type' => ['required', Rule::in(SubscriptionPromoCode::DISCOUNT_TYPES)],
            'discount_value' => ['nullable', 'numeric', 'min:0'],
            'extra_months' => ['nullable', 'integer', 'min:0', 'max:24'],
            'applicable_modules' => ['required', 'array', 'min:1'],
            'applicable_modules.*' => ['required', 'string', Rule::enum(SubscriptionModule::class)],
            'starts_on' => ['required', 'date'],
            'ends_on' => ['nullable', 'date', 'after_or_equal:starts_on'],
            'max_uses' => ['nullable', 'integer', 'min:1'],
            'is_active' => ['required', 'boolean'],
            'remark' => ['required', 'string', 'max:500'],
        ]);

        $this->promoCodes->update($actor, $promoCode, $validated, $validated['remark']);

        return back()->with('success', 'Promo code updated.');
    }

    public function destroy(Request $request, SubscriptionPromoCode $promoCode): RedirectResponse
    {
        $actor = $this->internalAuth->authorizeOrAbort($request, PermissionCodes::INTERNAL_SUBSCRIPTION_PROMOS_MANAGE);
        $validated = $request->validate([
            'remark' => ['required', 'string', 'max:500'],
        ]);

        $this->promoCodes->softDelete($actor, $promoCode, $validated['remark']);

        return back()->with('success', 'Promo code removed.');
    }
}
