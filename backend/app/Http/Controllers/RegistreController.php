<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Models\Entry;
use App\Models\Journal;
use App\Support\AccountingResponseMapper;
use App\Support\AccountingRead;
use Illuminate\Http\Request;

class RegistreController extends Controller
{
    public function index(Request $request): array
    {
        return AccountingRead::consistent(function () use ($request) {
            $owner = $request->user();
            // Materialize every collection and DTO inside one database snapshot.
            $accounts = $owner->accounts()->orderBy('numero_compte')->get();
            $journals = $owner->journals()->orderBy('code_journal')->get();
            $entries = $owner->entries()->with('lines')
                ->orderBy('date_ecriture')->orderBy('id')->get();

            return [
                'utilisateurId' => (string) $owner->getRawOriginal('id'),
                'comptes' => $accounts->map(fn (Account $account) => AccountingResponseMapper::accountForRead($account))->all(),
                'journaux' => $journals->map(fn (Journal $journal) => AccountingResponseMapper::journal($journal))->all(),
                'ecritures' => $entries->map(fn (Entry $entry) => AccountingResponseMapper::entry($entry))->all(),
            ];
        });
    }
}
