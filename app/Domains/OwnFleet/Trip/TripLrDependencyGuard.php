<?php

namespace App\Domains\OwnFleet\Trip;

use App\Domains\Consignment\Dependency\LrDependencyBlocker;
use App\Domains\Consignment\Dependency\LrDependencyGuard;
use App\Domains\OwnFleet\Enums\TripStatus;
use App\Models\DriverAdvanceEntry;
use App\Models\LorryReceipt;
use App\Models\Trip;

/**
 * Blocks LR cancel/soft-delete when an OwnFleet Trip dependency exists (Rules §8–§9).
 */
final class TripLrDependencyGuard implements LrDependencyGuard
{
    public function blockersForCancel(LorryReceipt $lorryReceipt): array
    {
        $active = Trip::query()
            ->where('company_id', $lorryReceipt->company_id)
            ->where(function ($q) use ($lorryReceipt): void {
                $q->where('lorry_receipt_id', $lorryReceipt->id);
                if ($lorryReceipt->trip_id !== null) {
                    $q->orWhere('id', $lorryReceipt->trip_id);
                }
            })
            ->whereNull('deleted_at')
            ->where('status', '!=', TripStatus::Cancelled->value)
            ->exists();

        if (! $active) {
            return [];
        }

        return [
            new LrDependencyBlocker(
                code: 'trip.active',
                message: 'Cannot cancel LR while an active OwnFleet Trip exists.',
                source: 'ownfleet.trip',
            ),
        ];
    }

    public function blockersForSoftDelete(LorryReceipt $lorryReceipt): array
    {
        $trip = Trip::query()
            ->where('company_id', $lorryReceipt->company_id)
            ->where(function ($q) use ($lorryReceipt): void {
                $q->where('lorry_receipt_id', $lorryReceipt->id);
                if ($lorryReceipt->trip_id !== null) {
                    $q->orWhere('id', $lorryReceipt->trip_id);
                }
            })
            ->whereNull('deleted_at')
            ->withCount('expenses')
            ->first();

        if ($trip === null) {
            return [];
        }

        $hasAdvances = DriverAdvanceEntry::query()
            ->where('company_id', $lorryReceipt->company_id)
            ->where('trip_id', $trip->id)
            ->whereNull('deleted_at')
            ->exists();

        // Draft Trip created with the Own Vehicle Bilty may be cascade soft-deleted when clean.
        if ($trip->status === TripStatus::Pending && (int) $trip->expenses_count === 0 && ! $hasAdvances) {
            return [];
        }

        return [
            new LrDependencyBlocker(
                code: 'trip.exists',
                message: 'Cannot soft-delete LR while an active OwnFleet Trip or Trip expenses exist.',
                source: 'ownfleet.trip',
            ),
        ];
    }
}
