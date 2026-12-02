<?php

namespace App\Domains\Consignment;

use App\Domains\Consignment\Enums\LrStatus;
use App\Domains\Consignment\Enums\LrWorkflowContext;
use App\Domains\Consignment\Exceptions\LorryReceiptDomainException;
use App\Domains\Document\DocumentAttachmentService;
use App\Domains\Document\DocumentParentTypes;
use App\Domains\Document\DocumentTypeCatalog;
use App\Domains\Document\DocumentValidity;
use App\Domains\OwnFleet\Enums\TripStatus;
use App\Domains\OwnFleet\Trip\Exceptions\TripConflictException;
use App\Domains\OwnFleet\Trip\Exceptions\TripDomainException;
use App\Domains\OwnFleet\Trip\TripMovementService;
use App\Domains\OwnFleet\Trip\TripService;
use App\Domains\Rbac\PermissionAuthorizer;
use App\Domains\Rbac\PermissionCodes;
use App\Models\Branch;
use App\Models\Company;
use App\Models\LorryReceipt;
use App\Models\Trip;
use App\Models\User;
use App\Support\Audit\AuditAction;
use App\Support\Audit\AuditedTransaction;
use App\Support\Audit\AuditWriter;
use App\Support\Tenant\TenantContext;
use App\Support\Tenant\TenantContextHolder;
use Carbon\CarbonImmutable;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;

/**
 * Unified Bilty operational status transitions (OwnFleet + Broker sync helpers).
 */
final class LorryReceiptOperationalStatusService
{
    public function __construct(
        private readonly TripService $trips = new TripService,
        private readonly ?TripMovementService $movements = null,
        private readonly PermissionAuthorizer $authorizer = new PermissionAuthorizer,
        private readonly AuditedTransaction $auditedTransaction = new AuditedTransaction,
        private readonly AuditWriter $audit = new AuditWriter,
        private readonly ?DocumentAttachmentService $documents = null,
    ) {}

    private function movements(): TripMovementService
    {
        return $this->movements ?? app(TripMovementService::class);
    }

    private function documents(): DocumentAttachmentService
    {
        return $this->documents ?? app(DocumentAttachmentService::class);
    }

    /**
     * @param  array{
     *     status: string,
     *     starting_odometer?: string|null,
     *     ending_odometer?: string|null,
     *     departure_at?: string|null,
     *     actual_arrival_at?: string|null,
     *     expected_end_at?: string|null,
     *     pod_document?: UploadedFile|null,
     *     pod_number?: string|null,
     *     remark?: string|null
     * }  $payload
     */
    public function changeStatus(
        LorryReceipt $lorryReceipt,
        User $actor,
        array $payload,
    ): LorryReceipt {
        $company = Company::query()->findOrFail($lorryReceipt->company_id);
        $branch = Branch::query()->findOrFail($lorryReceipt->branch_id);

        if (! $this->authorizer->allowsCustomer($actor, PermissionCodes::LR_EDIT, $company, $branch)) {
            throw new LorryReceiptDomainException('Not authorized to change Bilty status.');
        }

        $target = LrStatus::tryFrom((string) $payload['status']);
        if ($target === null) {
            throw ValidationException::withMessages(['status' => 'Invalid status.']);
        }

        $current = $lorryReceipt->status;
        if ($current === $target) {
            return $lorryReceipt;
        }

        if ($lorryReceipt->workflow_context === LrWorkflowContext::OwnFleet) {
            return $this->changeOwnFleetStatus($lorryReceipt, $actor, $company, $branch, $current, $target, $payload);
        }

        throw ValidationException::withMessages([
            'status' => 'Manual status change is only supported for Own Vehicle Bilties. Broker status follows Hire, Delivery and Invoice.',
        ]);
    }

    public function markInProgressFromHire(LorryReceipt $lorryReceipt, User $actor): LorryReceipt
    {
        if ($lorryReceipt->status !== LrStatus::Pending) {
            return $lorryReceipt;
        }

        return $this->forceStatus($lorryReceipt, $actor, LrStatus::InProgress, 'Lorry Hire created — Bilty In Progress');
    }

    public function markInvoiced(LorryReceipt $lorryReceipt, User $actor): LorryReceipt
    {
        if ($lorryReceipt->status === LrStatus::Invoiced || $lorryReceipt->status === LrStatus::Cancelled) {
            return $lorryReceipt;
        }

        if ($lorryReceipt->status !== LrStatus::Delivered) {
            throw ValidationException::withMessages([
                'status' => 'Only Delivered Bilties can become Invoiced.',
            ]);
        }

        return $this->forceStatus($lorryReceipt, $actor, LrStatus::Invoiced, 'Customer Invoice created — Bilty Invoiced');
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function changeOwnFleetStatus(
        LorryReceipt $lorryReceipt,
        User $actor,
        Company $company,
        Branch $branch,
        LrStatus $current,
        LrStatus $target,
        array $payload,
    ): LorryReceipt {
        $allowed = match ($current) {
            LrStatus::Pending => [LrStatus::InProgress],
            LrStatus::InProgress => [LrStatus::Delivered],
            default => [],
        };

        if (! in_array($target, $allowed, true)) {
            throw ValidationException::withMessages([
                'status' => sprintf(
                    'Cannot change status from %s to %s.',
                    $current->label(),
                    $target->label(),
                ),
            ]);
        }

        $trip = $this->trips->tripForLorryReceipt($lorryReceipt);
        if ($trip === null) {
            throw ValidationException::withMessages([
                'status' => 'Own Vehicle Bilty has no internal Trip context. Contact support.',
            ]);
        }

        return $this->auditedTransaction->run(function () use (
            $lorryReceipt,
            $actor,
            $company,
            $branch,
            $current,
            $target,
            $payload,
            $trip,
        ): LorryReceipt {
            if ($target === LrStatus::InProgress) {
                if ($trip->status === TripStatus::Pending) {
                    $startingOdometer = filled($payload['starting_odometer'] ?? null)
                        ? (string) $payload['starting_odometer']
                        : ($trip->planned_starting_odometer !== null ? (string) $trip->planned_starting_odometer : '');
                    try {
                        $this->trips->dispatch($trip, $actor, [
                            'starting_odometer' => $startingOdometer,
                            'departure_at' => $payload['departure_at'] ?? null,
                        ]);
                    } catch (ValidationException $e) {
                        throw $e;
                    } catch (TripConflictException|TripDomainException $e) {
                        throw ValidationException::withMessages(['starting_odometer' => $e->getMessage()]);
                    }
                }

                // Multi-Point trips share one physical dispatch: advance sibling Pending Bilties too.
                $siblings = LorryReceipt::query()
                    ->where('company_id', $company->id)
                    ->where('trip_id', $trip->id)
                    ->whereKeyNot($lorryReceipt->id)
                    ->where('status', LrStatus::Pending->value)
                    ->whereNull('deleted_at')
                    ->get();
                foreach ($siblings as $sibling) {
                    $this->applyStatus(
                        $sibling,
                        $actor,
                        $company,
                        $branch,
                        LrStatus::Pending,
                        LrStatus::InProgress,
                        'OwnFleet Trip dispatched — sibling Bilty In Progress',
                    );
                }
            }

            if ($target === LrStatus::Delivered) {
                $freshTrip = $trip->fresh();
                if ($freshTrip !== null && $freshTrip->status === TripStatus::InProgress) {
                    $this->reconcileSimpleOneWayIfEmpty($freshTrip, $lorryReceipt, $actor, $company);

                    try {
                        $this->trips->complete($freshTrip, $actor, [
                            'ending_odometer' => (string) ($payload['ending_odometer'] ?? ''),
                            'actual_arrival_at' => $payload['actual_arrival_at'] ?? null,
                            'expected_end_at' => $payload['expected_end_at'] ?? null,
                        ]);
                    } catch (ValidationException $e) {
                        throw $e;
                    } catch (TripConflictException|TripDomainException $e) {
                        throw ValidationException::withMessages(['ending_odometer' => $e->getMessage()]);
                    }
                } elseif ($freshTrip === null || $freshTrip->status !== TripStatus::Completed) {
                    throw ValidationException::withMessages([
                        'status' => 'Trip must be In Progress or Completed before marking Delivered.',
                    ]);
                }

                $podDocument = $payload['pod_document'] ?? null;
                if ($podDocument instanceof UploadedFile) {
                    $podNumber = filled($payload['pod_number'] ?? null)
                        ? trim((string) $payload['pod_number'])
                        : null;
                    $this->documents()->uploadAndAttach(
                        $actor,
                        $company,
                        $branch,
                        DocumentParentTypes::LORRY_RECEIPT,
                        $lorryReceipt->id,
                        $podDocument,
                        documentType: DocumentTypeCatalog::POD,
                        label: $podNumber !== null ? 'POD — '.$podNumber : 'POD — '.$lorryReceipt->lr_number,
                        remark: filled($payload['remark'] ?? null)
                            ? trim((string) $payload['remark'])
                            : 'Attach POD on delivery for Bilty '.$lorryReceipt->lr_number,
                        validity: new DocumentValidity(documentNumber: $podNumber),
                    );
                }
            }

            return $this->applyStatus(
                $lorryReceipt,
                $actor,
                $company,
                $branch,
                $current,
                $target,
                filled($payload['remark'] ?? null) ? (string) $payload['remark'] : null,
            );
        });
    }

    /**
     * When a One Way OwnFleet Bilty is marked Delivered directly from Bilty Register without
     * manual entries on the legacy Movement tab, reconcile its route + cargo weight/freight cleanly.
     */
    private function reconcileSimpleOneWayIfEmpty(
        Trip $trip,
        LorryReceipt $lr,
        User $actor,
        Company $company,
    ): void {
        if (($trip->trip_type ?? 'one_way') !== 'one_way') {
            return;
        }

        if ($trip->pickups()->whereNull('deleted_at')->exists()) {
            return;
        }

        if ($lr->from_station_id === null || $lr->to_station_id === null) {
            return;
        }

        $goodsRows = $lr->goodsRows()->get();
        if ($goodsRows->isEmpty()) {
            return;
        }

        $actualKg = '0.000';
        foreach ($goodsRows as $row) {
            $actualKg = bcadd($actualKg, number_format((float) $row->actual_weight, 3, '.', ''), 3);
        }
        $freight = number_format((float) $lr->freight_total, 2, '.', '');

        if (bccomp($actualKg, '0.000', 3) !== 1 || bccomp($freight, '0.00', 2) !== 1) {
            return;
        }

        $timezone = filled($company->timezone) ? (string) $company->timezone : 'Asia/Kolkata';
        $pickupDate = $lr->lr_date?->toDateString() ?? CarbonImmutable::now($timezone)->toDateString();

        $firstGoodsRow = $goodsRows->first();
        $pickup = $this->movements()->addPickup($trip, $actor, [
            'station_id' => $lr->from_station_id,
            'consignor_party_id' => $lr->consignor_party_id,
            'goods_description' => $firstGoodsRow->goods_description,
            'weight' => $actualKg,
            'pickup_date' => $pickupDate,
        ]);
        $drop = $this->movements()->addDrop($trip, $actor, [
            'station_id' => $lr->to_station_id,
            'consignee_party_id' => $lr->consignee_party_id,
        ]);
        $this->movements()->upsertAllocation($trip, $actor, [
            'trip_pickup_id' => $pickup->id,
            'trip_drop_id' => $drop->id,
            'allocation_weight' => $actualKg,
            'freight' => $freight,
        ]);
    }

    private function forceStatus(
        LorryReceipt $lorryReceipt,
        User $actor,
        LrStatus $target,
        string $remark,
    ): LorryReceipt {
        $company = Company::query()->findOrFail($lorryReceipt->company_id);
        $branch = Branch::query()->findOrFail($lorryReceipt->branch_id);

        return $this->auditedTransaction->run(function () use ($lorryReceipt, $actor, $company, $branch, $target, $remark): LorryReceipt {
            return $this->applyStatus(
                $lorryReceipt,
                $actor,
                $company,
                $branch,
                $lorryReceipt->status,
                $target,
                $remark,
            );
        });
    }

    private function applyStatus(
        LorryReceipt $lorryReceipt,
        User $actor,
        Company $company,
        Branch $branch,
        LrStatus $before,
        LrStatus $after,
        ?string $remark,
    ): LorryReceipt {
        return $this->withTenant($company, $branch, function () use ($lorryReceipt, $before, $after, $remark): LorryReceipt {
            $updates = [
                'status' => $after,
            ];

            if ($after === LrStatus::Delivered && $lorryReceipt->delivered_at === null) {
                $updates['delivered_at'] = CarbonImmutable::now('UTC');
            }

            $lorryReceipt->forceFill($updates)->save();

            $this->audit->write(
                AuditAction::Updated,
                LorryReceipt::class,
                $lorryReceipt->id,
                remark: $remark ?? ('Bilty status '.$before->value.' → '.$after->value),
                before: ['status' => $before->value],
                after: ['status' => $after->value],
            );

            return $lorryReceipt->fresh(['vehicle', 'trip']) ?? $lorryReceipt;
        });
    }

    /**
     * @template TReturn
     *
     * @param  \Closure(): TReturn  $callback
     * @return TReturn
     */
    private function withTenant(Company $company, Branch $branch, \Closure $callback): mixed
    {
        $previous = TenantContextHolder::get();
        TenantContextHolder::inject(new TenantContext(
            companyId: $company->id,
            branchId: $branch->id,
            ownerId: (string) $company->owner_user_id,
            isInternal: false,
            isOwnerScope: false,
        ));
        try {
            return $callback();
        } finally {
            if ($previous === null) {
                TenantContextHolder::clear();
            } else {
                TenantContextHolder::inject($previous);
            }
        }
    }
}
