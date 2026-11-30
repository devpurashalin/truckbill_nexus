<?php

namespace App\Domains\OwnFleet\Trip;

use App\Domains\Consignment\Enums\LrWorkflowContext;
use App\Domains\Consignment\LorryReceiptService;
use App\Domains\OwnFleet\Trip\Exceptions\TripConflictException;
use App\Domains\OwnFleet\Trip\Exceptions\TripDomainException;
use App\Models\Branch;
use App\Models\Company;
use App\Models\LorryReceipt;
use App\Models\Trip;
use App\Models\User;
use App\Support\Audit\AuditedTransaction;
use Illuminate\Validation\ValidationException;

/**
 * Single Own Vehicle Bilty submission creates/updates LR + internal Trip atomically.
 */
final class OwnFleetBiltyTripOrchestrator
{
    public function __construct(
        private readonly LorryReceiptService $lorryReceipts = new LorryReceiptService,
        private readonly TripService $trips = new TripService,
        private readonly AuditedTransaction $auditedTransaction = new AuditedTransaction,
    ) {}

    /**
     * @param  array<string, mixed>  $payload
     * @return array{lorry_receipt: LorryReceipt, trip: Trip|null}
     */
    public function create(
        Company $company,
        Branch $branch,
        User $actor,
        array $payload,
        bool $createTrip = true,
    ): array {
        return $this->auditedTransaction->run(function () use ($company, $branch, $actor, $payload, $createTrip): array {
            $lr = $this->lorryReceipts->create($company, $branch, $actor, $payload);

            if (! $createTrip || $lr->workflow_context !== LrWorkflowContext::OwnFleet) {
                return ['lorry_receipt' => $lr, 'trip' => null];
            }

            $tripPayload = [
                'vehicle_id' => (string) $lr->vehicle_id,
                'driver_party_id' => $payload['driver_party_id'] ?? null,
                'use_substitute_driver' => (bool) ($payload['use_substitute_driver'] ?? false),
                'substitute_driver_party_id' => $payload['substitute_driver_party_id'] ?? null,
                'trip_type' => $payload['trip_type'] ?? null,
                'start_at' => $payload['start_at'] ?? null,
                'expected_end_at' => $payload['expected_end_at'] ?? null,
                'planned_starting_odometer' => $payload['planned_starting_odometer'] ?? null,
                'expected_distance' => $payload['expected_distance'] ?? null,
                'planned_diesel_liters' => $payload['planned_diesel_liters'] ?? null,
                'diesel_rate_per_liter' => $payload['diesel_rate_per_liter'] ?? null,
                'diesel_budget' => $payload['diesel_budget'] ?? null,
                'planned_mileage_km_per_liter' => $payload['planned_mileage_km_per_liter'] ?? null,
                'planned_driver_advance' => $payload['planned_driver_advance'] ?? null,
                'planning_notes' => $payload['planning_notes'] ?? null,
                'driver_advance_payment_mode' => $payload['driver_advance_payment_mode'] ?? null,
                'driver_advance_bank_cash_account_id' => $payload['driver_advance_bank_cash_account_id'] ?? null,
                'multi_point_pickups' => $payload['multi_point_pickups'] ?? [],
                'multi_point_drops' => $payload['multi_point_drops'] ?? [],
            ];

            try {
                $trip = $this->trips->createFromLorryReceipt($lr, $actor, $tripPayload);
            } catch (ValidationException $e) {
                throw $e;
            } catch (TripConflictException|TripDomainException $e) {
                throw ValidationException::withMessages(['vehicle_id' => $e->getMessage()]);
            }

            return ['lorry_receipt' => $lr->fresh(['vehicle', 'driver', 'trip']), 'trip' => $trip];
        });
    }

    /**
     * Atomically update a Pending OwnFleet Bilty and its linked Trip planning/driver fields.
     *
     * @param  array<string, mixed>  $payload
     * @return array{lorry_receipt: LorryReceipt, trip: Trip|null}
     */
    public function update(
        LorryReceipt $lorryReceipt,
        User $actor,
        array $payload,
    ): array {
        return $this->auditedTransaction->run(function () use ($lorryReceipt, $actor, $payload): array {
            $updatedLr = $this->lorryReceipts->update($lorryReceipt, $actor, $payload);

            if ($updatedLr->workflow_context !== LrWorkflowContext::OwnFleet) {
                return ['lorry_receipt' => $updatedLr, 'trip' => null];
            }

            $trip = $this->trips->tripForLorryReceipt($updatedLr);
            if ($trip === null) {
                return ['lorry_receipt' => $updatedLr, 'trip' => null];
            }

            try {
                $updatedTrip = $this->trips->updatePendingFromLorryReceipt($trip, $actor, [
                    'driver_party_id' => $payload['driver_party_id'] ?? null,
                    'use_substitute_driver' => (bool) ($payload['use_substitute_driver'] ?? false),
                    'substitute_driver_party_id' => $payload['substitute_driver_party_id'] ?? null,
                    'trip_type' => $payload['trip_type'] ?? null,
                    'start_at' => $payload['start_at'] ?? null,
                    'expected_end_at' => $payload['expected_end_at'] ?? null,
                    'planned_starting_odometer' => $payload['planned_starting_odometer'] ?? null,
                    'expected_distance' => $payload['expected_distance'] ?? null,
                    'planned_diesel_liters' => $payload['planned_diesel_liters'] ?? null,
                    'diesel_rate_per_liter' => $payload['diesel_rate_per_liter'] ?? null,
                    'diesel_budget' => $payload['diesel_budget'] ?? null,
                    'planned_mileage_km_per_liter' => $payload['planned_mileage_km_per_liter'] ?? null,
                    'planned_driver_advance' => $payload['planned_driver_advance'] ?? null,
                    'planning_notes' => $payload['planning_notes'] ?? null,
                    'driver_advance_payment_mode' => $payload['driver_advance_payment_mode'] ?? null,
                    'driver_advance_bank_cash_account_id' => $payload['driver_advance_bank_cash_account_id'] ?? null,
                ]);
            } catch (ValidationException $e) {
                throw $e;
            } catch (TripConflictException|TripDomainException $e) {
                throw ValidationException::withMessages(['status' => $e->getMessage()]);
            }

            return [
                'lorry_receipt' => $updatedLr->fresh(['vehicle', 'driver', 'trip']) ?? $updatedLr,
                'trip' => $updatedTrip,
            ];
        });
    }
}
