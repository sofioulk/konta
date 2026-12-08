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
            ['1111', 'Capital social'],
            ['1117', 'Capital personnel'],
            ['3421', 'Clients'],
            ['4411', 'Fournisseurs'],
            ['7111', 'Ventes de marchandises'],
            ['6111', 'Achats de marchandises'],
            ['4455', 'TVA facturée'],
            ['3455', 'TVA récupérable'],
            ['5141', 'Banque'],
            ['5161', 'Caisse'],
        ] as [$number, $label]) {
            Account::firstOrCreate(
                ['user_id' => $user->id, 'numero_compte' => $number],
                ['libelle_compte' => $label, 'type_compte' => AccountClassification::forNumber($number)],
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
