<?php

namespace App\Domains\Broker\LinkedBilty;

use App\Domains\Broker\Enums\LorryHireStatus;
use App\Models\LinkedBiltyGroup;
use App\Models\LinkedBiltyGroupMember;
use App\Models\LorryHire;
use Illuminate\Database\Eloquent\Collection;

/**
 * Dependency-free lookup for open Linked Bilty group membership on Lorry Hires.
 */
final class LinkedBiltyGroupLookup
{
    public function openGroupForHire(LorryHire $hire): ?LinkedBiltyGroup
    {
        $member = LinkedBiltyGroupMember::query()
            ->where('company_id', $hire->company_id)
            ->whereNull('deleted_at')
            ->where(function ($query) use ($hire): void {
                $query->where('lorry_hire_id', $hire->id)
                    ->orWhere('lorry_receipt_id', $hire->lorry_receipt_id);
            })
            ->whereHas('group', fn ($group) => $group
                ->where('company_id', $hire->company_id)
                ->where('status', 'open')
                ->whereNull('deleted_at'))
            ->with('group')
            ->first();

        return $member?->group;
    }

    public function isHireInOpenGroup(LorryHire $hire): bool
    {
        return $this->openGroupForHire($hire) !== null;
    }

    /**
     * @return Collection<int, LorryHire>
     */
    public function activeHiresInGroup(LinkedBiltyGroup $group): Collection
    {
        $members = LinkedBiltyGroupMember::query()
            ->where('company_id', $group->company_id)
            ->where('linked_bilty_group_id', $group->id)
            ->whereNull('deleted_at')
            ->get(['lorry_hire_id', 'lorry_receipt_id']);

        $hireIds = $members->pluck('lorry_hire_id')->filter()->values()->all();
        $receiptIds = $members->pluck('lorry_receipt_id')->filter()->values()->all();

        if ($hireIds === [] && $receiptIds === []) {
            return new Collection;
        }

        return LorryHire::query()
            ->where('company_id', $group->company_id)
            ->whereNull('deleted_at')
            ->where('status', '!=', LorryHireStatus::Cancelled->value)
            ->where(function ($query) use ($hireIds, $receiptIds): void {
                if ($hireIds !== []) {
                    $query->whereIn('id', $hireIds);
                }
                if ($receiptIds !== []) {
                    $query->orWhereIn('lorry_receipt_id', $receiptIds);
                }
            })
            ->orderBy('hire_number')
            ->orderBy('id')
            ->get();
    }
}
