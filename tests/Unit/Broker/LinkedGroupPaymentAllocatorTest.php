<?php

use App\Domains\Broker\Exceptions\BrokerDomainException;
use App\Domains\Broker\LinkedBilty\LinkedGroupPaymentAllocator;

test('proportional group payment allocates 2500 across 6000 and 4000', function () {
    $allocator = new LinkedGroupPaymentAllocator;

    $result = $allocator->allocate([
        'hire-a' => '6000.00',
        'hire-b' => '4000.00',
    ], '2500.00');

    expect($result)->toBe([
        'hire-a' => '1500.00',
        'hire-b' => '1000.00',
    ]);
});

test('residual rounding is deterministic and sums to payment', function () {
    $allocator = new LinkedGroupPaymentAllocator;

    $result = $allocator->allocate([
        'a' => '100.00',
        'b' => '100.00',
        'c' => '100.00',
    ], '10.00');

    $sum = '0.00';
    foreach ($result as $amount) {
        $sum = bcadd($sum, $amount, 2);
    }

    expect($sum)->toBe('10.00')
        ->and(array_sum(array_map('floatval', $result)))->toEqual(10.0);
});

test('over-allocation is rejected', function () {
    $allocator = new LinkedGroupPaymentAllocator;

    expect(fn () => $allocator->allocate([
        'a' => '100.00',
    ], '100.01'))->toThrow(BrokerDomainException::class);
});

test('signed allocation without negative members matches proportional allocation', function () {
    $result = (new LinkedGroupPaymentAllocator)->allocateSigned(['a' => '6000.00', 'b' => '4000.00'], '2500.00');

    expect($result)->toBe([
        'a' => ['allocation' => '1500.00', 'cash' => '1500.00', 'offset' => '0.00'],
        'b' => ['allocation' => '1000.00', 'cash' => '1000.00', 'offset' => '0.00'],
    ]);
});

test('signed allocation settles a negative member against its siblings without a negative disbursement', function () {
    $result = (new LinkedGroupPaymentAllocator)->allocateSigned(['a' => '6000.00', 'b' => '-1000.00'], '2500.00');

    expect($result)->toBe([
        'a' => ['allocation' => '3000.00', 'cash' => '2500.00', 'offset' => '500.00'],
        'b' => ['allocation' => '-500.00', 'cash' => '0.00', 'offset' => '-500.00'],
    ]);
});

test('signed allocation keeps cash equal to the payment and offsets balanced', function () {
    $result = (new LinkedGroupPaymentAllocator)->allocateSigned([
        'a' => '3333.33',
        'b' => '-777.77',
        'c' => '1234.56',
        'd' => '-0.01',
        'e' => '999.99',
    ], '1789.45');

    $cash = '0.00';
    $offset = '0.00';
    foreach ($result as $line) {
        expect(bccomp($line['cash'], '0', 2))->toBeGreaterThanOrEqual(0)
            ->and(bcadd($line['cash'], $line['offset'], 2))->toBe($line['allocation']);
        $cash = bcadd($cash, $line['cash'], 2);
        $offset = bcadd($offset, $line['offset'], 2);
    }

    expect($cash)->toBe('1789.45')->and($offset)->toBe('0.00');
});

test('signed allocation rejects payments above the group net and groups without a payable balance', function () {
    $allocator = new LinkedGroupPaymentAllocator;

    expect(fn () => $allocator->allocateSigned(['a' => '6000.00', 'b' => '-1000.00'], '5000.01'))
        ->toThrow(BrokerDomainException::class, 'cannot exceed the group payable balance')
        ->and(fn () => $allocator->allocateSigned(['a' => '1000.00', 'b' => '-1000.00'], '1.00'))
        ->toThrow(BrokerDomainException::class, 'No payable balance');
});
