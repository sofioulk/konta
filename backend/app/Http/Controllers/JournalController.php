<?php

namespace App\Http\Controllers;

use App\Models\Journal;
use Illuminate\Http\Request;

class JournalController extends Controller
{
    public function index(Request $request)
    {
        return Journal::where('user_id', $request->user()->id)
            ->orderBy('code_journal')
            ->get()
            ->map(fn (Journal $journal) => [
                'id' => $journal->id,
                'codeJournal' => $journal->code_journal,
                'libelleJournal' => $journal->libelle_journal,
                'typeJournal' => $journal->type_journal,
            ]);
    }
}
