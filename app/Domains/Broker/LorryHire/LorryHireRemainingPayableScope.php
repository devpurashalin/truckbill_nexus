<?php

namespace App\Domains\Broker\LorryHire;

use App\Domains\Broker\Enums\LorryHireStatus;
use App\Models\LorryHire;
use Illuminate\Database\Eloquent\Builder;

/**
 * SQL scope: payable hires have a positive persisted outstanding (balance due).
 *
 * {@see LorryHireCalculationService::summarize()} is authoritative in PHP; vouchers are
 * deducted in {@see TransporterVoucherService::refreshHireBalances()} on create and edit.
 */
final class LorryHireRemainingPayableScope
{
    /**
     * @param  Builder<LorryHire>  $query
     */
    public static function applyPositiveRemaining(Builder $query): void
    {
        $query->where('lorry_hires.status', '!=', LorryHireStatus::Cancelled->value)
            ->whereRaw('GREATEST(0, CAST(lorry_hires.outstanding_amount AS DECIMAL(18,2))) > 0');
    }
}
