<?php

namespace App\Mail;

use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/**
 * Onboarding email verification code (legacy OnboardingOtpNotification).
 */
class OnboardingOtpMail extends TransactionalMail
{
    /**
     * An expired code is useless, so retries stay inside the OTP validity window.
     */
    public int $tries = 3;

    public function __construct(
        public readonly string $otpId,
        public readonly string $otp,
        public readonly int $ttlMinutes,
    ) {}

    /**
     * @return list<int>
     */
    public function backoff(): array
    {
        return [10, 30];
    }

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Your TruckBill Email Verification OTP');
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.onboarding.otp',
            with: [
                'subject' => 'Your TruckBill Email Verification OTP',
                'otp' => $this->otp,
                'ttlMinutes' => $this->ttlMinutes,
            ],
        );
    }

    public function deliveryKey(): ?string
    {
        return $this->otpId;
    }
}
