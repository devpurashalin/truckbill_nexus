<?php

namespace App\Mail;

use App\Domains\Subscription\Billing\SubscriptionInvoiceService;
use App\Models\SubscriptionInvoice;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Throwable;

class SubscriptionInvoiceMail extends TransactionalMail
{
    public function __construct(
        public readonly string $companyName,
        public readonly string $invoiceNumber,
        public readonly string $htmlBody,
        public readonly ?string $invoiceId = null,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: '[SAMPLE] TruckBill subscription invoice '.$this->invoiceNumber,
        );
    }

    public function content(): Content
    {
        return new Content(
            htmlString: '<p>Company: <strong>'.e($this->companyName)
                .'</strong></p><p>This is a <strong>sample / non-production</strong> subscription invoice email. '
                .'It is not a legally operative tax invoice.</p>'
                .'<hr>'.$this->htmlBody,
        );
    }

    /**
     * Exhausted retries mark the invoice email failed so the daily retry picks it up;
     * approval and payment are never touched.
     */
    public function failed(Throwable $exception): void
    {
        $invoice = $this->invoiceId === null
            ? null
            : SubscriptionInvoice::query()->whereKey($this->invoiceId)->first();

        if ($invoice !== null) {
            app(SubscriptionInvoiceService::class)->recordEmailAttempt($invoice, false, $exception->getMessage());
        }
    }
}
