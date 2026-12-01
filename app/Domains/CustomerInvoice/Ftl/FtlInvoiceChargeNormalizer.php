<?php

declare(strict_types=1);

namespace App\Domains\CustomerInvoice\Ftl;

use App\Domains\OwnFleet\Invoice\Enums\TripInvoiceChargeType;
use Illuminate\Validation\ValidationException;

/**
 * Shared OwnFleet-style invoice charge rows for trip invoices and unified FTL invoices (Rules §10).
 */
final class FtlInvoiceChargeNormalizer
{
    /**
     * @param  array<mixed>  $raw
     * @return list<array{charge_type: TripInvoiceChargeType, description: string, amount: numeric-string}>
     */
    public function normalize(array $raw): array
    {
        $normalized = [];
        foreach ($raw as $index => $row) {
            if (! is_array($row)) {
                continue;
            }

            $type = TripInvoiceChargeType::tryFrom((string) ($row['charge_type'] ?? ''));
            if ($type === null) {
                throw ValidationException::withMessages([
                    "charges.{$index}.charge_type" => 'Invalid additional charge type.',
                ]);
            }

            $description = trim((string) ($row['description'] ?? ''));
            if ($description === '') {
                throw ValidationException::withMessages([
                    "charges.{$index}.description" => 'Description is required.',
                ]);
            }

            $amount = $this->money($row['amount'] ?? null, "charges.{$index}.amount");
            if (bccomp($amount, '0', 2) !== 1) {
                throw ValidationException::withMessages([
                    "charges.{$index}.amount" => 'Additional charge amount must be positive.',
                ]);
            }

            $normalized[] = [
                'charge_type' => $type,
                'description' => $description,
                'amount' => $amount,
            ];
        }

        return $normalized;
    }

    /**
     * @param  list<array{charge_type: TripInvoiceChargeType, description: string, amount: numeric-string}>  $charges
     * @return numeric-string
     */
    public function total(array $charges): string
    {
        $sum = '0.00';
        foreach ($charges as $charge) {
            $sum = bcadd($sum, $charge['amount'], 2);
        }

        return $sum;
    }

    /**
     * @return numeric-string
     */
    private function money(mixed $value, string $field): string
    {
        if (! is_numeric($value)) {
            throw ValidationException::withMessages([$field => 'A valid amount is required.']);
        }

        return number_format((float) $value, 2, '.', '');
    }
}
