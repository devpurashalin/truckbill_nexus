<?php

declare(strict_types=1);

namespace App\Domains\Communications;

use App\Domains\Communications\Enums\CommunicationChannel;
use App\Domains\Communications\Enums\CommunicationCreditEntryType;
use App\Models\CommunicationCreditLedgerEntry;
use App\Models\Company;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class CommunicationCreditService
{
    public function availableMicros(Company $company, CommunicationChannel $channel): int
    {
        $totals = CommunicationCreditLedgerEntry::query()
            ->where('company_id', $company->id)
            ->where('channel', $channel->value)
            ->selectRaw('SUM(amount_micros) as total')
            ->value('total');

        return (int) ($totals ?? 0);
    }

    public function record(
        Company $company,
        CommunicationChannel $channel,
        CommunicationCreditEntryType $entryType,
        int $amountMicros,
        ?string $referenceType = null,
        ?string $referenceId = null,
        ?string $remark = null,
        ?User $actor = null,
    ): CommunicationCreditLedgerEntry {
        return CommunicationCreditLedgerEntry::query()->create([
            'company_id' => $company->id,
            'channel' => $channel->value,
            'entry_type' => $entryType->value,
            'amount_micros' => $amountMicros,
            'reference_type' => $referenceType,
            'reference_id' => $referenceId,
            'remark' => $remark,
            'actor_user_id' => $actor?->id,
        ]);
    }

    /**
     * @return array{reservation_id: string, reserved_micros: int}
     */
    public function reserve(
        Company $company,
        CommunicationChannel $channel,
        int $requiredMicros,
        string $referenceType,
        string $referenceId,
        ?User $actor = null,
    ): array {
        if ($requiredMicros <= 0) {
            return ['reservation_id' => Str::uuid()->toString(), 'reserved_micros' => 0];
        }

        return DB::transaction(function () use ($company, $channel, $requiredMicros, $referenceType, $referenceId, $actor): array {
            $available = $this->availableMicros($company, $channel);

            if ($available < $requiredMicros) {
                throw new CommunicationCreditException('Insufficient communication credits.');
            }

            $reservationId = Str::uuid()->toString();

            try {
                $this->record(
                    $company,
                    $channel,
                    CommunicationCreditEntryType::Reserved,
                    -$requiredMicros,
                    $referenceType,
                    $referenceId,
                    'credit_reservation:'.$reservationId,
                    $actor,
                );
            } catch (QueryException) {
                throw new CommunicationCreditException('Unable to reserve communication credits.');
            }

            return ['reservation_id' => $reservationId, 'reserved_micros' => $requiredMicros];
        });
    }

    public function markReservationConsumed(
        Company $company,
        CommunicationChannel $channel,
        string $referenceType,
        string $referenceId,
        ?User $actor = null,
    ): void {
        $this->record(
            $company,
            $channel,
            CommunicationCreditEntryType::Consumed,
            0,
            $referenceType,
            $referenceId,
            'reservation_consumed',
            $actor,
        );
    }

    public function releaseReservation(
        Company $company,
        CommunicationChannel $channel,
        int $reservedMicros,
        string $referenceType,
        string $referenceId,
        ?User $actor = null,
    ): void {
        if ($reservedMicros <= 0) {
            return;
        }

        $this->record(
            $company,
            $channel,
            CommunicationCreditEntryType::Released,
            $reservedMicros,
            $referenceType,
            $referenceId,
            'reservation_released',
            $actor,
        );
    }
}
