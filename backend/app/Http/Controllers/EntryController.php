<?php

namespace App\Http\Controllers;

use App\Models\Entry;
use App\Models\EntryLine;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

class EntryController extends Controller
{
    private const MAX_CENTS = 9007199254740991;

    public function index(Request $request)
    {
        return Entry::where('user_id', $request->user()->id)
            ->with('lines')
            ->orderBy('date_ecriture')
            ->orderBy('id')
            ->get()
            ->map(fn (Entry $entry) => $this->item($entry));
    }

    public function show(Request $request, int $entry)
    {
        return $this->item($this->owned($request, $entry)->load('lines'));
    }

    public function store(Request $request)
    {
        $data = $this->validated($request);
        $entry = DB::transaction(function () use ($request, $data) {
            $entry = Entry::create($this->columns($data, $request->user()->id));
            $this->replaceLines($entry, $data['lignes']);

            return $entry->load('lines');
        });

        return response()->json($this->item($entry), 201);
    }

    public function update(Request $request, int $entry)
    {
        $model = $this->owned($request, $entry);
        $data = $this->validated($request, $model->id);
        DB::transaction(function () use ($model, $request, $data) {
            $model->update($this->columns($data, $request->user()->id));
            $this->replaceLines($model, $data['lignes']);
        });

        return $this->item($model->load('lines'));
    }

    public function destroy(Request $request, int $entry)
    {
        $this->owned($request, $entry)->delete();

        return response()->noContent();
    }

    private function owned(Request $request, int $id): Entry
    {
        return Entry::where('user_id', $request->user()->id)->findOrFail($id);
    }

    private function validated(Request $request, ?int $except = null): array
    {
        $userId = $request->user()->id;
        $validator = Validator::make($request->all(), [
            'dateEcriture' => [
                'required', 'date_format:Y-m-d',
                'after_or_equal:1900-01-01', 'before_or_equal:2099-12-31',
            ],
            'reference' => ['required', 'string', 'max:255'],
            'libelleEcriture' => ['required', 'string', 'max:255'],
            'journalId' => [
                'required', 'integer',
                Rule::exists('journals', 'id')->where('user_id', $userId),
            ],
            'lignes' => ['required', 'array', 'list', 'min:2'],
            'lignes.*' => ['required', 'array'],
            'lignes.*.compteId' => [
                'required', 'integer',
                Rule::exists('accounts', 'id')->where('user_id', $userId),
            ],
            'lignes.*.debitCentimes' => ['required', 'integer', 'min:0', 'max:'.self::MAX_CENTS],
            'lignes.*.creditCentimes' => ['required', 'integer', 'min:0', 'max:'.self::MAX_CENTS],
            'lignes.*.ordre' => ['sometimes', 'required', 'integer', 'min:1'],
        ]);
        $validator->after(function ($validator) use ($request, $except, $userId) {
            if ($validator->errors()->any()) {
                return;
            }

            $reference = trim((string) $request->input('reference', ''));
            $referenceExists = $reference !== '' && Entry::where('user_id', $userId)
                ->when($except, fn ($query) => $query->where('id', '!=', $except))
                ->whereRaw('LOWER(reference) = ?', [mb_strtolower($reference)])
                ->exists();

            if ($referenceExists) {
                $validator->errors()->add('reference', 'Cette référence existe déjà.');
            }

            $debit = 0;
            $credit = 0;
            foreach ($request->input('lignes') as $i => $line) {
                if (array_key_exists('ordre', $line) && $line['ordre'] !== $i + 1) {
                    $validator->errors()->add("lignes.$i.ordre", 'L’ordre des lignes doit suivre leur position.');
                }

                $d = $line['debitCentimes'] ?? null;
                $c = $line['creditCentimes'] ?? null;
                if (!is_int($d)) {
                    $validator->errors()->add("lignes.$i.debitCentimes", 'Le débit doit être un entier en centimes.');
                }
                if (!is_int($c)) {
                    $validator->errors()->add("lignes.$i.creditCentimes", 'Le crédit doit être un entier en centimes.');
                }
                if (!is_int($d) || !is_int($c)) {
                    continue;
                }

                if (($d > 0) === ($c > 0)) {
                    $validator->errors()->add("lignes.$i.debitCentimes", 'Chaque ligne doit avoir soit un débit, soit un crédit positif.');
                }

                $debit += $d;
                $credit += $c;
            }

            if ($validator->errors()->any()) {
                return;
            }

            if ($debit <= 0 || $debit !== $credit || $debit > self::MAX_CENTS) {
                $validator->errors()->add('equilibre', 'Le total débit doit être égal au total crédit et supérieur à zéro.');
            }
        });

        return $validator->validate();
    }

    private function columns(array $data, int $userId): array
    {
        return [
            'user_id' => $userId,
            'journal_id' => $data['journalId'],
            'date_ecriture' => $data['dateEcriture'],
            'reference' => trim($data['reference']),
            'libelle_ecriture' => trim($data['libelleEcriture']),
        ];
    }

    private function replaceLines(Entry $entry, array $lines): void
    {
        $entry->lines()->delete();
        foreach ($lines as $index => $line) {
            EntryLine::create([
                'user_id' => $entry->user_id,
                'entry_id' => $entry->id,
                'account_id' => $line['compteId'],
                'debit_centimes' => $line['debitCentimes'],
                'credit_centimes' => $line['creditCentimes'],
                'ordre' => $index + 1,
            ]);
        }
    }

    private function item(Entry $entry): array
    {
        return [
            'id' => $entry->id,
            'dateEcriture' => $entry->date_ecriture,
            'reference' => $entry->reference,
            'libelleEcriture' => $entry->libelle_ecriture,
            'journalId' => $entry->journal_id,
            'utilisateurId' => $entry->user_id,
            'lignes' => $entry->lines->map(fn ($line) => [
                'id' => $line->id,
                'compteId' => $line->account_id,
                'debitCentimes' => (int) $line->debit_centimes,
                'creditCentimes' => (int) $line->credit_centimes,
                'ordre' => $line->ordre,
            ])->all(),
        ];
    }
}
