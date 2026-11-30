<?php

namespace App\Mail;

use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

class InvitationMail extends TransactionalMail
{
    public function __construct(
        public readonly string $acceptUrl,
        public readonly string $companyName,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'You are invited to TruckBill',
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.invitations.team',
            with: [
                'subject' => 'You are invited to TruckBill',
                'companyName' => $this->companyName,
                'url' => $this->acceptUrl,
            ],
        );
    }

    /**
     * The accept URL carries a single-use token, so each issued link is delivered once.
     */
    public function deliveryKey(): ?string
    {
        return $this->acceptUrl;
    }
}
