<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Models\VatSnapshot;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class VatController extends Controller
{
    public function index(Request $request)
    {
        return VatSnapshot::where('user_id', $request->user()->id)
            ->orderByDesc('date_generation')
            ->orderByDesc('id')
            ->get()
            ->map(fn (VatSnapshot $snapshot) => $this->item($snapshot));
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'periodeDebut' => [
                'required', 'date_format:Y-m-d',
                'after_or_equal:1900-01-01', 'before_or_equal:2099-12-31',
            ],
            'periodeFin' => [
                'required', 'date_format:Y-m-d',
                'after_or_equal:periodeDebut', 'before_or_equal:2099-12-31',
            ],
        ]);

        $userId = $request->user()->id;
        $accounts = Account::where('user_id', $userId)
            ->whereIn('numero_compte', ['4455', '3455'])
            ->pluck('id', 'numero_compte');

        if (!$accounts->has('4455') || !$accounts->has('3455')) {
            throw ValidationException::withMessages(['periodeDebut' => 'Comptes TVA 4455 et 3455 requis.']);
        }

        $sums = DB::table('entry_lines as l')
            ->join('entries as e', 'e.id', '=', 'l.entry_id')
            ->where('e.user_id', $userId)
            ->whereBetween('e.date_ecriture', [$data['periodeDebut'], $data['periodeFin']])
            ->whereIn('l.account_id', $accounts->values()->all())
            ->select('l.account_id', 'l.debit_centimes', 'l.credit_centimes')
            ->get();

        $collected = 0;
        $deductible = 0;
        foreach ($sums as $line) {
            if ((int) $line->account_id === (int) $accounts['4455']) {
                $collected += (int) $line->credit_centimes - (int) $line->debit_centimes;
            }
            if ((int) $line->account_id === (int) $accounts['3455']) {
                $deductible += (int) $line->debit_centimes - (int) $line->credit_centimes;
            }
        }

        $net = $collected - $deductible;
        foreach ([$collected, $deductible, $net] as $amount) {
            if (!is_int($amount) || abs($amount) > 9007199254740991) {
                throw ValidationException::withMessages(['periodeDebut' => 'Montant TVA hors limites.']);
            }
        }
        $snapshot = VatSnapshot::create([
            'user_id' => $userId,
            'periode_debut' => $data['periodeDebut'],
            'periode_fin' => $data['periodeFin'],
            'tva_collectee_centimes' => $collected,
            'tva_deductible_centimes' => $deductible,
            'montant_net_centimes' => $net,
            'date_generation' => now(),
        ]);

        return response()->json($this->item($snapshot), 201);
    }

    private function item(VatSnapshot $snapshot): array
    {
        return [
            'id' => $snapshot->id,
            'periodeDebut' => $snapshot->periode_debut,
            'periodeFin' => $snapshot->periode_fin,
            'tvaCollecteeCentimes' => (int) $snapshot->tva_collectee_centimes,
            'tvaDeductibleCentimes' => (int) $snapshot->tva_deductible_centimes,
            'montantNetCentimes' => (int) $snapshot->montant_net_centimes,
            'dateGeneration' => $snapshot->date_generation->toIso8601String(),
            'utilisateurId' => $snapshot->user_id,
        ];
    }
}
