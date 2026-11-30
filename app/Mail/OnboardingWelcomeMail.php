<?php

namespace App\Mail;

use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/**
 * Sent once when a Lead completes onboarding (legacy OnboardingWelcomeNotification).
 * Never carries credentials.
 */
class OnboardingWelcomeMail extends TransactionalMail
{
    public function __construct(
        public readonly string $invitationId,
        public readonly string $name,
        public readonly string $loginUrl,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Welcome to TruckBill');
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.onboarding.welcome',
            with: [
                'subject' => 'Welcome to TruckBill',
                'name' => $this->name,
                'loginUrl' => $this->loginUrl,
            ],
        );
    }

    public function deliveryKey(): ?string
    {
        return $this->invitationId;
    }
}
