<?php

namespace App\Support;

use App\Models\Entry;
use App\Models\Journal;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

final class PersistedEntryIntegrity
{
    /**
     * @param Collection<array-key, \App\Models\EntryLine> $lines
     * @param Collection<array-key, \App\Models\Account> $accounts Accounts keyed by ID.
     * @return array{debit: int, credit: int}
     */
    public static function check(Entry $entry, ?Journal $journal, Collection $lines, Collection $accounts): array
    {
        if ($journal === null || (string) $journal->getRawOriginal('id') !== (string) $entry->getRawOriginal('journal_id')
            || (string) $journal->getRawOriginal('user_id') !== (string) $entry->getRawOriginal('user_id')) {
            throw ValidationException::withMessages(['journalId' => 'Le journal de votre espace comptable est indisponible.']);
        }

        Validator::make([
            'dateEcriture' => $entry->date_ecriture,
            'libelleEcriture' => $entry->libelle_ecriture,
            'referencePiece' => $entry->reference_piece,
            'datePiece' => $entry->date_piece,
        ], AccountingRules::entryFieldRules(true))->validate();

        $normalized = [];
        $errors = [];
        foreach ($lines->sortBy('ordre')->values() as $index => $line) {
            if ((int) $line->ordre !== $index + 1
                || (string) $line->getRawOriginal('entry_id') !== (string) $entry->getRawOriginal('id')
                || (string) $line->getRawOriginal('user_id') !== (string) $entry->getRawOriginal('user_id')) {
                $errors["lignes.$index"] = 'L’ordre des lignes ou leur appartenance à votre espace comptable est invalide.';
            }
            $accountId = (string) $line->getRawOriginal('account_id');
            $account = $accounts->get($accountId);
            if ($account === null || (string) $account->getRawOriginal('user_id') !== (string) $entry->getRawOriginal('user_id')) {
                $errors["lignes.$index.compteId"] = 'Le compte comptable de votre espace est indisponible.';
            } else {
                try {
                    $type = AccountClassification::forNumber($account->numero_compte);
                } catch (\InvalidArgumentException) {
                    $type = null;
                }
                if ($type === null || $account->type_compte !== $type) {
                    $errors["lignes.$index.compteId"] = 'Le type enregistré d’un compte comptable ne correspond pas à son numéro.';
                }
            }
            $debit = AccountingRules::storedAmount($line->debit_centimes);
            $credit = AccountingRules::storedAmount($line->credit_centimes);
            if ($debit === null || $credit === null) {
                $errors["lignes.$index.debitCentimes"] = 'Le montant enregistré est invalide ou dépasse la limite monétaire autorisée.';
            }
            $normalized[] = [
                'compteId' => $accountId,
                'debitCentimes' => $debit,
                'creditCentimes' => $credit,
            ];
        }
        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
        $assessment = AccountingRules::inspectLines($normalized);
        if ($assessment['errors'] !== []) {
            throw ValidationException::withMessages($assessment['errors']);
        }
        return ['debit' => $assessment['debit'], 'credit' => $assessment['credit']];
    }

    /**
     * @param Collection<array-key, \App\Models\EntryLine> $lines
     * @param Collection<array-key, \App\Models\EntryLine> $originalLines
     */
    public static function checkInverse(Entry $reversal, Collection $lines, Entry $original, Collection $originalLines): void
    {
        if ((string) $reversal->getRawOriginal('id') === (string) $original->getRawOriginal('id')
            || (string) $reversal->getRawOriginal('user_id') !== (string) $original->getRawOriginal('user_id')
            || (string) $reversal->getRawOriginal('contrepassation_de_id') !== (string) $original->getRawOriginal('id')
            || $original->validated_at === null
            || AccountingRules::storedAmount($original->numero_ecriture) === null
            || (int) $original->numero_ecriture < 1
            || $lines->count() !== $originalLines->count()) {
            throw ValidationException::withMessages(['contrepassationDeId' => 'Le lien de contrepassation enregistré est invalide.']);
        }
        $ordered = $lines->sortBy('ordre')->values();
        $source = $originalLines->sortBy('ordre')->values();
        foreach ($ordered as $index => $line) {
            $originalLine = $source[$index];
            if ((string) $line->getRawOriginal('id') === (string) $originalLine->getRawOriginal('id')
                || (string) $line->getRawOriginal('account_id') !== (string) $originalLine->getRawOriginal('account_id')
                || (int) $line->ordre !== (int) $originalLine->ordre
                || AccountingRules::storedAmount($line->debit_centimes) !== AccountingRules::storedAmount($originalLine->credit_centimes)
                || AccountingRules::storedAmount($line->credit_centimes) !== AccountingRules::storedAmount($originalLine->debit_centimes)) {
                throw ValidationException::withMessages(["lignes.$index" => 'Chaque ligne de contrepassation doit inverser exactement le débit et le crédit de sa ligne d’origine.']);
            }
        }
    }
}
