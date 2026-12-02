<?php

namespace App\Domains\Accounting\Enums;

enum AccountNature: string
{
    case Asset = 'asset';
    case Liability = 'liability';
    case Income = 'income';
    case Expense = 'expense';
    case Equity = 'equity';

    public function label(): string
    {
        return match ($this) {
            self::Asset => 'Asset',
            self::Liability => 'Liability',
            self::Income => 'Income',
            self::Expense => 'Expense',
            self::Equity => 'Equity',
        };
    }
}
