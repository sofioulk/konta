<?php

namespace App\Support;

final class AccountingRules
{
    public const MAX = 9007199254740991;

    public static function isCanonicalId(mixed $value): bool
    {
        if (is_int($value)) {
            return $value > 0 && $value <= self::MAX;
        }
        if (! is_string($value) || preg_match('/^[1-9][0-9]*$/D', $value) !== 1) {
            return false;
        }

        // String IDs may exceed JavaScript's exact integer range, but not PHP's.
        $maximum = (string) PHP_INT_MAX;
        $length = strlen($value);

        return $length < strlen($maximum)
            || ($length === strlen($maximum) && strcmp($value, $maximum) <= 0);
    }

    public static function entryFieldRules(bool $requireDocument): array
    {
        return [
            'dateEcriture' => ['required', 'date_format:Y-m-d', 'after_or_equal:1900-01-01', 'before_or_equal:2099-12-31'],
            'libelleEcriture' => ['required', 'string', 'max:255'],
            'referencePiece' => $requireDocument
                ? ['required', 'string', 'max:255']
                : ['sometimes', 'nullable', 'string', 'max:255'],
            'datePiece' => $requireDocument
                ? ['required', 'date_format:Y-m-d', 'after_or_equal:1900-01-01', 'before_or_equal:2099-12-31']
                : ['sometimes', 'nullable', 'date_format:Y-m-d', 'after_or_equal:1900-01-01', 'before_or_equal:2099-12-31'],
        ];
    }

    /**
     * Inspect normalized entry lines from a request or persisted rows.
     *
     * @return array{errors: array<string, string>, debit: int, credit: int}
     */
    public static function inspectLines(array $lines): array
    {
        $errors = [];
        $debit = 0;
        $credit = 0;
        $accounts = [];

        if (count($lines) < 2) {
            $errors['lignes'] = 'Au moins deux lignes sont requises.';
        }

        foreach ($lines as $index => $line) {
            $d = $line['debitCentimes'] ?? null;
            $c = $line['creditCentimes'] ?? null;
            if (! is_int($d) || ! is_int($c) || $d < 0 || $c < 0 || $d > self::MAX || $c > self::MAX) {
                $errors["lignes.$index.debitCentimes"] = 'Chaque montant doit être positif ou nul et respecter la limite autorisée.';

                continue;
            }
            if (($d > 0) === ($c > 0)) {
                $errors["lignes.$index.debitCentimes"] = 'Un seul montant, au débit ou au crédit, doit être strictement positif.';
            }
            if ($d > self::MAX - $debit || $c > self::MAX - $credit) {
                $errors['equilibre'] = 'Les totaux de l’écriture dépassent la limite monétaire autorisée.';

                continue;
            }
            $debit += $d;
            $credit += $c;
            $accounts[(string) ($line['compteId'] ?? '')] = true;
        }

        if (count($accounts) < 2) {
            $errors['lignes'] = 'Au moins deux comptes comptables distincts sont requis.';
        }
        if ($debit < 1 || $debit !== $credit) {
            $errors['equilibre'] ??= 'Écriture déséquilibrée : les totaux du débit et du crédit doivent être égaux et strictement positifs.';
        }

        return compact('errors', 'debit', 'credit');
    }

    public static function storedAmount(mixed $value): ?int
    {
        if (! is_int($value) && ! is_string($value)) {
            return null;
        }
        $decimal = (string) $value;
        if (preg_match('/^(0|[1-9][0-9]*)$/D', $decimal) !== 1
            || strlen($decimal) > strlen((string) self::MAX)
            || (strlen($decimal) === strlen((string) self::MAX)
                && strcmp($decimal, (string) self::MAX) > 0)) {
            return null;
        }

        return (int) $decimal;
    }
}
