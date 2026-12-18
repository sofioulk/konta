<?php

namespace App\Support;

use App\Models\Account;
use App\Models\Entry;
use App\Models\Journal;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;

final class AccountingResponseMapper
{
    public static function accountForRead(Account $account): array
    {
        try {
            $data = self::account($account);
        } catch (InvalidArgumentException) {
            throw ValidationException::withMessages([
                'comptes' => 'Données comptables incohérentes : le numéro d’un compte comptable est invalide.',
            ]);
        }
        if ($account->type_compte !== $data['typeCompte']) {
            throw ValidationException::withMessages([
                'comptes' => 'Données comptables incohérentes : le type enregistré d’un compte comptable ne correspond pas à son numéro.',
            ]);
        }
        return $data;
    }

    public static function account(Account $account): array
    {
        return [
            'id' => (string) $account->getRawOriginal('id'),
            'numeroCompte' => $account->numero_compte,
            'libelleCompte' => $account->libelle_compte,
            'typeCompte' => AccountClassification::forNumber($account->numero_compte),
        ];
    }

    public static function journal(Journal $journal): array
    {
        return [
            'id' => (string) $journal->getRawOriginal('id'),
            'codeJournal' => $journal->code_journal,
            'libelleJournal' => $journal->libelle_journal,
            'typeJournal' => $journal->type_journal,
        ];
    }

    public static function entry(Entry $entry): array
    {
        $data = [
            'id' => (string) $entry->getRawOriginal('id'),
            'utilisateurId' => (string) $entry->getRawOriginal('user_id'),
            'journalId' => (string) $entry->getRawOriginal('journal_id'),
            'dateEcriture' => $entry->date_ecriture,
            'libelleEcriture' => $entry->libelle_ecriture,
            'referencePiece' => $entry->reference_piece,
            'datePiece' => $entry->date_piece,
            'numeroEcriture' => $entry->numero_ecriture === null ? null : (int) $entry->numero_ecriture,
            'validatedAt' => $entry->validated_at?->toIso8601String(),
            'createdAt' => $entry->created_at?->toIso8601String(),
            'updatedAt' => $entry->updated_at?->toIso8601String(),
            'contrepassationDeId' => $entry->contrepassation_de_id === null ? null : (string) $entry->getRawOriginal('contrepassation_de_id'),
            'lignes' => $entry->lines->sortBy('ordre')->values()->map(fn ($line) => [
                'id' => (string) $line->getRawOriginal('id'),
                'compteId' => (string) $line->getRawOriginal('account_id'),
                'debitCentimes' => (int) $line->debit_centimes,
                'creditCentimes' => (int) $line->credit_centimes,
                'ordre' => (int) $line->ordre,
            ])->all(),
        ];
        $data['revision'] = hash('sha256', json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));
        return $data;
    }
}
