<?php

namespace App\Mail;

use App\Models\Crm\Lead;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/**
 * Internal new-lead alert for Super Admin / Internal Admin (legacy LeadCapturedNotification).
 */
class LeadCapturedMail extends TransactionalMail
{
    public function __construct(
        public readonly Lead $lead,
        public readonly string $recipientEmail,
        public readonly ?string $createdByName = null,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: $this->subjectLine());
    }

    public function content(): Content
    {
        $referrerHost = filled($this->lead->referrer)
            ? parse_url((string) $this->lead->referrer, PHP_URL_HOST)
            : null;

        return new Content(
            view: 'emails.leads.captured',
            with: [
                'subject' => $this->subjectLine(),
                'lead' => $this->lead,
                'leadUrl' => route('admin.crm.leads.show', $this->lead),
                'createdByName' => $this->createdByName,
                'trafficSource' => $this->lead->utm_source
                    ?: (is_string($referrerHost) && $referrerHost !== '' ? $referrerHost : 'Direct'),
                'trafficMedium' => $this->lead->utm_medium ?: '—',
            ],
        );
    }

    public function deliveryKey(): ?string
    {
        return $this->lead->id.'|'.strtolower($this->recipientEmail);
    }

    private function subjectLine(): string
    {
        return ($this->createdByName === null ? 'New website lead: ' : 'New lead: ').$this->lead->contact_name;
    }
}
