<?php

namespace App\Domains\Broker\Presentation;

use App\Domains\Broker\Enums\BrokerAdjustmentType;
use App\Models\BrokerAdjustment;
use App\Models\LorryReceipt;
use App\Support\Presentation\FreightAmountPresentation;
use Illuminate\Support\Collection;

/**
 * Memo / POD dialog "Selected Bilties" rows: customer freight rate and Bilty amount with the hire's
 * read-only Shortage / Damage, plus totals. Money is redacted for No-Freight viewers.
 */
final class MemoPodContextPresenter
{
    public function __construct(
        private readonly FreightAmountPresentation $freightPresentation,
    ) {}

    /**
     * @param  Collection<int, LorryReceipt>  $receipts  loaded with goodsRows, vehicle and lorryHire.adjustments
     * @return array{
     *     can_view_freight: bool,
     *     receipts: list<array{
     *         id: string,
     *         lr_number: string,
     *         vehicle_registration: string|null,
     *         freight_rate: string|null,
     *         bilty_amount: string|null,
     *         shortage: string|null,
     *         damage: string|null
     *     }>,
     *     totals: array{bilty_amount: string|null, shortage: string|null, damage: string|null}
     * }
     */
    public function present(Collection $receipts, bool $maySeeFreight): array
    {
        $totals = ['bilty_amount' => '0.00', 'shortage' => '0.00', 'damage' => '0.00'];
        $rows = [];

        foreach ($receipts as $receipt) {
            $amounts = [
                'bilty_amount' => $this->decimal($receipt->freight_total),
                'shortage' => $this->adjustmentTotal($receipt, BrokerAdjustmentType::Shortage),
                'damage' => $this->adjustmentTotal($receipt, BrokerAdjustmentType::Damage),
            ];
            foreach ($amounts as $key => $amount) {
                $totals[$key] = bcadd($totals[$key], $amount, 2);
            }

            $rows[] = [
                'id' => $receipt->id,
                'lr_number' => $receipt->lr_number,
                'vehicle_registration' => $receipt->vehicle?->registration_number,
                'freight_rate' => $this->freightPresentation->presentRate($receipt->goodsRows->first()?->freight_rate, $maySeeFreight),
                'bilty_amount' => $this->freightPresentation->presentAmount($amounts['bilty_amount'], $maySeeFreight),
                'shortage' => $this->freightPresentation->presentAmount($amounts['shortage'], $maySeeFreight),
                'damage' => $this->freightPresentation->presentAmount($amounts['damage'], $maySeeFreight),
            ];
        }

        return [
            'can_view_freight' => $maySeeFreight,
            'receipts' => $rows,
            'totals' => array_map(
                fn (string $total): ?string => $this->freightPresentation->presentAmount($total, $maySeeFreight),
                $totals,
            ),
        ];
    }

    /**
     * @return numeric-string
     */
    private function adjustmentTotal(LorryReceipt $receipt, BrokerAdjustmentType $type): string
    {
        $adjustments = $receipt->lorryHire === null ? collect() : $receipt->lorryHire->adjustments;

        return $adjustments
            ->filter(fn (BrokerAdjustment $adjustment): bool => $adjustment->type === $type)
            ->reduce(
                fn (string $sum, BrokerAdjustment $adjustment): string => bcadd($sum, $this->decimal($adjustment->amount), 2),
                '0.00',
            );
    }

    /**
     * @return numeric-string
     */
    private function decimal(mixed $value): string
    {
        return number_format((float) ($value ?? 0), 2, '.', '');
    }
}
