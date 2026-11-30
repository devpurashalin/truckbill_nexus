<?php

namespace App\Domains\Crm;

use App\Mail\LeadCapturedMail;
use App\Models\Crm\Lead;
use App\Models\InternalRoleAssignment;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Mail;

/**
 * Queues the internal new-lead alert for active Super Admins and Internal Admins
 * (legacy recipients: Super Admin + Admin). Legacy sends no customer acknowledgement.
 */
final class LeadCapturedNotifier
{
    public function notify(Lead $lead, ?User $createdBy = null): void
    {
        $recipients = User::query()
            ->internal()
            ->whereNull('deactivated_at')
            ->whereNotNull('email')
            ->where(fn (Builder $query) => $query
                ->where('is_super_admin', true)
                ->orWhereIn('id', InternalRoleAssignment::query()
                    ->select('user_id')
                    ->whereNull('deactivated_at')
                    ->whereHas('role', fn (Builder $role) => $role->where('slug', 'internal.admin'))))
            ->when($createdBy !== null, fn (Builder $query) => $query->whereKeyNot($createdBy?->id))
            ->get(['id', 'email']);

        foreach ($recipients as $recipient) {
            Mail::to($recipient->email)->send(new LeadCapturedMail(
                lead: $lead,
                recipientEmail: (string) $recipient->email,
                createdByName: $createdBy?->name,
            ));
        }
    }
}
