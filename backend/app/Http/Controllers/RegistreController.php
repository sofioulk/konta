<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Models\Entry;
use App\Models\Journal;
use App\Support\AccountingDto;
use App\Support\AccountingRead;
use Illuminate\Http\Request;

class RegistreController extends Controller
{
    public function index(Request $request): array
    {
        return AccountingRead::consistent(function () use ($request) {
            $ownerId = $request->user()->id;
            // Materialize every collection and DTO inside one database snapshot.
            $accounts = Account::where('user_id', $ownerId)->orderBy('numero_compte')->get();
            $journals = Journal::where('user_id', $ownerId)->orderBy('code_journal')->get();
            $entries = Entry::where('user_id', $ownerId)->with('lines')
                ->orderBy('date_ecriture')->orderBy('id')->get();
            return [
                'utilisateurId' => (string) $request->user()->getRawOriginal('id'),
                'comptes' => $accounts->map(fn (Account $account) => AccountingDto::accountForRead($account))->all(),
                'journaux' => $journals->map(fn (Journal $journal) => AccountingDto::journal($journal))->all(),
                'ecritures' => $entries->map(fn (Entry $entry) => AccountingDto::entry($entry))->all(),
            ];
        });
    }
}
