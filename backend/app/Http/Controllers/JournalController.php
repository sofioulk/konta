<?php

namespace App\Http\Controllers;

use App\Models\Journal;
use App\Support\AccountingDto;
use Illuminate\Http\Request;

class JournalController extends Controller
{
    public function index(Request $request)
    {
        return Journal::where('user_id', $request->user()->id)
            ->orderBy('code_journal')
            ->get()
            ->map(fn (Journal $journal) => AccountingDto::journal($journal));
    }
}
