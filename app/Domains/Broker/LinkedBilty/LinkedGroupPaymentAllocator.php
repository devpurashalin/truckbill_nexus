<?php

namespace App\Domains\Broker\LinkedBilty;

use App\Domains\Broker\Exceptions\BrokerDomainException;
use App\Support\Formatting\DisplayNumberFormatter;

/**
 * Proportional Linked Bilty group payment allocation (Rules §11).
 *
 * Deterministic residual rounding: largest-remainder method on scale-2 money.
 */
final class LinkedGroupPaymentAllocator
{
    /**
     * @param  array<string, numeric-string>  $eligibleOutstandingByHireId  keyed by lorry_hire_id
     * @param  numeric-string|float|int  $groupPaymentAmount
     * @return array<string, numeric-string> allocation by lorry_hire_id (only positive shares)
     */
    public function allocate(array $eligibleOutstandingByHireId, string|float|int $groupPaymentAmount): array
    {
        $payment = $this->money($groupPaymentAmount);
        if (bccomp($payment, '0', 2) !== 1) {
            throw new BrokerDomainException('Group payment amount must be greater than zero.');
        }

        $totalEligible = '0.00';
        foreach ($eligibleOutstandingByHireId as $outstanding) {
            $value = $this->money($outstanding);
            if (bccomp($value, '0', 2) === -1) {
                throw new BrokerDomainException('Eligible outstanding cannot be negative for proportional allocation.');
            }
            $totalEligible = bcadd($totalEligible, $value, 2);
        }

        if (bccomp($totalEligible, '0', 2) !== 1) {
            throw new BrokerDomainException('No eligible outstanding balance for group payment.');
        }

        if (bccomp($payment, $totalEligible, 2) === 1) {
            throw new BrokerDomainException('Group payment cannot exceed total eligible outstanding.');
        }

        /** @var array<string, array{floor: numeric-string, remainder: numeric-string}> $parts */
        $parts = [];
        $allocated = '0.00';

        foreach ($eligibleOutstandingByHireId as $hireId => $outstanding) {
            $shareExact = bcdiv(bcmul($payment, $this->money($outstanding), 8), $totalEligible, 8);
            $floor = bcadd($shareExact, '0', 2);
            $remainder = bcsub($shareExact, $floor, 8);
            $parts[$hireId] = [
                'floor' => $floor,
                'remainder' => $remainder,
            ];
            $allocated = bcadd($allocated, $floor, 2);
        }

        $residualUnits = (int) bcmul(bcsub($payment, $allocated, 2), '100', 0);
        if ($residualUnits > 0) {
            uasort($parts, function (array $a, array $b): int {
                return bccomp($b['remainder'], $a['remainder'], 8);
            });

            foreach (array_keys($parts) as $hireId) {
                if ($residualUnits <= 0) {
                    break;
                }
                $parts[$hireId]['floor'] = bcadd($parts[$hireId]['floor'], '0.01', 2);
                $residualUnits--;
            }
        }

        $result = [];
        foreach (array_keys($eligibleOutstandingByHireId) as $hireId) {
            if (bccomp($parts[$hireId]['floor'], '0', 2) === 1) {
                $result[$hireId] = $parts[$hireId]['floor'];
            }
        }

        return $result;
    }

    /**
     * Legacy Combined Payment allocation over signed member balances (storeCombinedPayment parity).
     *
     * Every member receives payment × balance / group net. A member with a negative balance therefore
     * receives a negative share, which is settled internally against its positive siblings ("offset");
     * only positive cash shares become vouchers, so a negative balance never becomes a negative disbursement.
     * Per member: allocation = cash + offset. Σ allocation = Σ cash = payment; Σ offset = 0.
     *
     * @param  array<string, numeric-string>  $signedBalanceByHireId  remaining balance after reservations, keyed by lorry_hire_id
     * @param  numeric-string|float|int  $payment
     * @return array<string, array{allocation: numeric-string, cash: numeric-string, offset: numeric-string}>
     */
    public function allocateSigned(array $signedBalanceByHireId, string|float|int $payment): array
    {
        $payment = $this->money($payment);
        if (bccomp($payment, '0', 2) !== 1) {
            throw new BrokerDomainException('Combined payment amount must be greater than zero.');
        }

        $net = '0.00';
        /** @var array<string, numeric-string> $positives */
        $positives = [];
        /** @var array<string, numeric-string> $negatives */
        $negatives = [];
        foreach ($signedBalanceByHireId as $hireId => $balance) {
            $value = $this->money($balance);
            $net = bcadd($net, $value, 2);
            if (bccomp($value, '0', 2) === 1) {
                $positives[$hireId] = $value;
            } elseif (bccomp($value, '0', 2) === -1) {
                $negatives[$hireId] = bcmul($value, '-1', 2);
            }
        }

        if (bccomp($net, '0', 2) !== 1) {
            throw new BrokerDomainException('No payable balance remains for this Linked Bilty group.');
        }

        if (bccomp($payment, $net, 2) === 1) {
            throw new BrokerDomainException('Combined payment cannot exceed the group payable balance of '.DisplayNumberFormatter::amount($net).'.');
        }

        $result = [];
        foreach (array_keys($signedBalanceByHireId) as $hireId) {
            $result[$hireId] = ['allocation' => '0.00', 'cash' => '0.00', 'offset' => '0.00'];
        }

        $offsetTotal = '0.00';
        foreach ($negatives as $hireId => $absBalance) {
            $share = bcadd(bcdiv(bcmul($payment, $absBalance, 8), $net, 8), '0', 2);
            $negativeShare = bcmul($share, '-1', 2);
            $result[$hireId] = ['allocation' => $negativeShare, 'cash' => '0.00', 'offset' => $negativeShare];
            $offsetTotal = bcadd($offsetTotal, $share, 2);
        }

        $positiveAllocations = $this->allocate($positives, bcadd($payment, $offsetTotal, 2));
        $offsetShares = bccomp($offsetTotal, '0', 2) === 1
            ? $this->allocate($positiveAllocations, $offsetTotal)
            : [];

        foreach ($positiveAllocations as $hireId => $allocation) {
            $offset = $offsetShares[$hireId] ?? '0.00';
            $result[$hireId] = [
                'allocation' => $allocation,
                'cash' => bcsub($allocation, $offset, 2),
                'offset' => $offset,
            ];
        }

        return $result;
    }

    /**
     * @return numeric-string
     */
    private function money(mixed $value): string
    {
        if (! is_numeric($value)) {
            throw new BrokerDomainException('A valid monetary amount is required.');
        }

        return number_format((float) $value, 2, '.', '');
    }
}
