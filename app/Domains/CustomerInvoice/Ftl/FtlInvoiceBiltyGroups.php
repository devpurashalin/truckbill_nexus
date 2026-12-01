<?php

declare(strict_types=1);

namespace App\Domains\CustomerInvoice\Ftl;

use App\Models\LorryReceipt;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;

/**
 * Groups FTL Bilties by Memo / POD number for invoice selection and lines.
 *
 * Memo groups are ordered by Memo Date then Memo number; Bilties without a Memo / POD form the
 * "NO POD" group, which is always last. Within a group Bilties keep Bilty Date / number order.
 */
final class FtlInvoiceBiltyGroups
{
    public const NO_POD_LABEL = 'NO POD';

    /**
     * @param  iterable<LorryReceipt>  $receipts  Receipts with `delivery` loaded.
     * @return list<array{memo_number: string|null, memo_date: CarbonInterface|null, receipts: list<LorryReceipt>}>
     */
    public function group(iterable $receipts): array
    {
        $byMemo = [];
        $withoutMemo = [];

        foreach (Collection::make($receipts)->sortBy([['lr_date', 'asc'], ['lr_number', 'asc']]) as $receipt) {
            $memo = trim((string) ($receipt->delivery->memo_number ?? ''));
            if ($memo === '') {
                $withoutMemo[] = $receipt;

                continue;
            }
            $byMemo[$memo][] = $receipt;
        }

        $groups = [];
        foreach ($byMemo as $memo => $members) {
            $memoDate = Collection::make($members)
                ->map(fn (LorryReceipt $receipt): ?CarbonInterface => $receipt->delivery?->memo_date)
                ->filter()
                ->sort()
                ->first();
            $groups[] = ['memo_number' => (string) $memo, 'memo_date' => $memoDate, 'receipts' => $members];
        }

        usort($groups, static function (array $left, array $right): int {
            $leftDate = $left['memo_date']?->toDateString() ?? '9999-12-31';
            $rightDate = $right['memo_date']?->toDateString() ?? '9999-12-31';

            return [$leftDate, $left['memo_number']] <=> [$rightDate, $right['memo_number']];
        });

        if ($withoutMemo !== []) {
            $groups[] = ['memo_number' => null, 'memo_date' => null, 'receipts' => $withoutMemo];
        }

        return $groups;
    }

    /**
     * Receipts in invoice-line order (memo groups first, NO POD last).
     *
     * @param  iterable<LorryReceipt>  $receipts
     * @return list<LorryReceipt>
     */
    public function ordered(iterable $receipts): array
    {
        $ordered = [];
        foreach ($this->group($receipts) as $group) {
            array_push($ordered, ...$group['receipts']);
        }

        return $ordered;
    }
}
