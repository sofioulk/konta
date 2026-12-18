<?php

namespace App\Http\Controllers;

use App\Models\Journal;
use App\Support\AccountingResponseMapper;
use Illuminate\Http\Request;

class JournalController extends Controller
{
    public function index(Request $request)
    {
        return $request->user()->journals()
            ->orderBy('code_journal')
            ->get()
            ->map(fn (Journal $journal) => AccountingResponseMapper::journal($journal));
    }
}
