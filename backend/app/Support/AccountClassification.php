<?php

namespace App\Support;

use InvalidArgumentException;

final class AccountClassification
{
    public static function forNumber(string $number): string
    {
        if (! preg_match('/^[1-8][0-9]{3,9}$/D', $number)) {
            throw new InvalidArgumentException('Invalid account number.');
        }

        return match ($number[0]) {
            '1' => 'Financement permanent',
            '2', '3' => 'Actif',
            '4' => 'Passif',
            '5' => 'Trésorerie',
            '6' => 'Charges',
            '7' => 'Produits',
            '8' => 'Résultats',
        };
    }
}
