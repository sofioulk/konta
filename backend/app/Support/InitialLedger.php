<?php

namespace App\Support;

use App\Models\Account;
use App\Models\Journal;
use App\Models\User;

class InitialLedger
{
    public static function seed(User $user): void
    {
        foreach ([
            ['3421', 'Clients', 'Actif'],
            ['4411', 'Fournisseurs', 'Passif'],
            ['7111', 'Ventes de marchandises', 'Produits'],
            ['6111', 'Achats de marchandises', 'Charges'],
            ['4455', 'TVA facturée', 'Passif'],
            ['3455', 'TVA récupérable', 'Actif'],
            ['5141', 'Banque', 'Trésorerie'],
            ['5161', 'Caisse', 'Trésorerie'],
        ] as [$number, $label, $type]) {
            Account::firstOrCreate(
                ['user_id' => $user->id, 'numero_compte' => $number],
                ['libelle_compte' => $label, 'type_compte' => $type],
            );
        }
        foreach ([
            ['AC', 'Achats', 'Achats'],
            ['VE', 'Ventes', 'Ventes'],
            ['BQ', 'Banque', 'Trésorerie'],
            ['CA', 'Caisse', 'Trésorerie'],
            ['OD', 'Opérations diverses', 'Général'],
        ] as [$code, $label, $type]) {
            Journal::firstOrCreate(
                ['user_id' => $user->id, 'code_journal' => $code],
                ['libelle_journal' => $label, 'type_journal' => $type],
            );
        }
    }
}
