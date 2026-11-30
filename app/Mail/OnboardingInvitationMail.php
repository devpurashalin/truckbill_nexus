<?php

namespace App\Mail;

use App\Domains\Crm\Onboarding\LeadOnboardingService;
use App\Models\Crm\LeadOnboardingInvitation;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Support\Str;
use Throwable;

/**
 * Lead onboarding link (legacy OnboardingInvitationNotification).
 */
class OnboardingInvitationMail extends TransactionalMail
{
    public function __construct(
        public readonly string $invitationId,
        public readonly string $name,
        public readonly string $url,
        public readonly int $expiryDays,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Your TruckBill Onboarding Link');
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.onboarding.invite',
            with: [
                'subject' => 'Your TruckBill Onboarding Link',
                'name' => $this->name,
                'url' => $this->url,
                'expiryDays' => $this->expiryDays,
            ],
        );
    }

    public function deliveryKey(): ?string
    {
        return $this->invitationId;
    }

    public function failed(Throwable $exception): void
    {
        LeadOnboardingInvitation::query()
            ->whereKey($this->invitationId)
            ->where('delivery_status', LeadOnboardingService::DELIVERY_QUEUED)
            ->update([
                'delivery_status' => 'failed',
                'delivery_error' => Str::limit($exception->getMessage(), 500),
            ]);
    }
}
