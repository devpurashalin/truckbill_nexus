<?php

namespace App\Domains\Broker\LorryHire;

use App\Domains\Broker\Enums\LorryHireStatus;
use App\Domains\Consignment\Dependency\LrDependencyBlocker;
use App\Domains\Consignment\Dependency\LrDependencyGuard;
use App\Domains\Consignment\Enums\LrStatus;
use App\Models\LinkedBiltyGroupMember;
use App\Models\LorryHire;
use App\Models\LorryReceipt;

/**
 * Blocks LR cancel/soft-delete when an active Broker Lorry Hire exists.
 */
final class LorryHireLrDependencyGuard implements LrDependencyGuard
{
    public function blockersForCancel(LorryReceipt $lorryReceipt): array
    {
        $active = LorryHire::query()
            ->where('company_id', $lorryReceipt->company_id)
            ->where('lorry_receipt_id', $lorryReceipt->id)
            ->whereNull('deleted_at')
            ->where('status', '!=', LorryHireStatus::Cancelled->value)
            ->exists();

        if (! $active) {
            return [];
        }

        return [
            new LrDependencyBlocker(
                code: 'lorry_hire.active',
                message: 'Cannot cancel LR while an active Broker Lorry Hire exists.',
                source: 'broker.lorry_hire',
            ),
        ];
    }

    public function blockersForSoftDelete(LorryReceipt $lorryReceipt): array
    {
        // Active hire blocks. Cancelled hire is cascade soft-deleted with the LR (Rules §11).
        $active = LorryHire::query()
            ->where('company_id', $lorryReceipt->company_id)
            ->where('lorry_receipt_id', $lorryReceipt->id)
            ->whereNull('deleted_at')
            ->where('status', '!=', LorryHireStatus::Cancelled->value)
            ->exists();

        if ($active) {
            return [
                new LrDependencyBlocker(
                    code: 'lorry_hire.active',
                    message: 'Cannot soft-delete LR while an active Broker Lorry Hire exists.',
                    source: 'broker.lorry_hire',
                ),
            ];
        }

        $groupIds = LinkedBiltyGroupMember::query()
            ->where('company_id', $lorryReceipt->company_id)
            ->where('lorry_receipt_id', $lorryReceipt->id)
            ->whereNull('deleted_at')
            ->whereHas('group', fn ($q) => $q->whereNull('deleted_at'))
            ->pluck('linked_bilty_group_id');

        if ($groupIds->isEmpty()) {
            return [];
        }

        $siblingIds = LinkedBiltyGroupMember::query()
            ->where('company_id', $lorryReceipt->company_id)
            ->whereIn('linked_bilty_group_id', $groupIds)
            ->where('lorry_receipt_id', '!=', $lorryReceipt->id)
            ->whereNull('deleted_at')
            ->pluck('lorry_receipt_id');

        if ($siblingIds->isEmpty()) {
            return [];
        }

        $nonPendingSibling = LorryReceipt::query()
            ->where('company_id', $lorryReceipt->company_id)
            ->whereIn('id', $siblingIds)
            ->whereNull('deleted_at')
            ->where('status', '!=', LrStatus::Pending->value)
            ->exists();

        $activeSiblingHire = LorryHire::query()
            ->where('company_id', $lorryReceipt->company_id)
            ->whereIn('lorry_receipt_id', $siblingIds)
            ->whereNull('deleted_at')
            ->where('status', '!=', LorryHireStatus::Cancelled->value)
            ->exists();

        if ($nonPendingSibling || $activeSiblingHire) {
            return [
                new LrDependencyBlocker(
                    code: 'linked_bilty_group.member_locked',
                    message: 'Cannot soft-delete LR while linked Bilty group members are non-pending or have active Lorry Hires.',
                    source: 'broker.linked_bilties',
                ),
            ];
        }

        return [];
    }
}
