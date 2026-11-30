<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Mail\Factory as MailFactory;
use Illuminate\Contracts\Mail\Mailer;
use Illuminate\Contracts\Queue\ShouldQueueAfterCommit;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\SentMessage;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Cache;

/**
 * Base for every TruckBill email: queued, released only after the surrounding
 * transaction commits, retried with backoff and recorded in failed_jobs when exhausted.
 *
 * A non-null {@see deliveryKey()} makes delivery at-most-once for that key, so queue
 * retries or repeated dispatches never send the same message twice.
 */
abstract class TransactionalMail extends Mailable implements ShouldQueueAfterCommit
{
    use Queueable, SerializesModels;

    private const DELIVERED_TTL_DAYS = 30;

    public int $tries = 5;

    /**
     * @return list<int>
     */
    public function backoff(): array
    {
        return [60, 300, 900, 1800];
    }

    public function deliveryKey(): ?string
    {
        return null;
    }

    /**
     * @param  MailFactory|Mailer  $mailer
     */
    public function send($mailer): ?SentMessage
    {
        $cacheKey = $this->deliveryCacheKey();
        if ($cacheKey !== null && Cache::has($cacheKey)) {
            return null;
        }

        $sent = parent::send($mailer);

        if ($cacheKey !== null) {
            Cache::put($cacheKey, true, now()->addDays(self::DELIVERED_TTL_DAYS));
        }

        return $sent;
    }

    private function deliveryCacheKey(): ?string
    {
        $key = $this->deliveryKey();

        return $key === null ? null : 'mail:delivered:'.hash('sha256', static::class.'|'.$key);
    }
}
