<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Models\Entry;
use App\Models\EntryLine;
use App\Models\Journal;
use App\Models\User;
use App\Models\VatSnapshot;
use App\Support\AccountClassification;
use App\Support\AccountingRules;
use App\Support\PersistedEntryIntegrity;
use DateTimeImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

class VatController extends Controller
{
    private const MAX = AccountingRules::MAX;

    public function index(Request $request)
    {
        return VatSnapshot::where('user_id', $request->user()->id)
            ->orderByDesc('date_generation')->orderByDesc('id')->get()
            ->map(fn (VatSnapshot $snapshot) => $this->item($snapshot));
    }

    public function store(Request $request)
    {
        $data = $this->validateRequest($request);
        return DB::transaction(function () use ($request, $data) {
            $ownerId = $request->user()->id;
            User::whereKey($ownerId)->lockForUpdate()->firstOrFail();
            $accounts = Account::where('user_id', $ownerId)->orderBy('id')->get();
            $byNumber = $accounts->keyBy('numero_compte');
            foreach (['4455', '3455'] as $root) {
                $account = $byNumber->get($root);
                if ($account === null || $account->type_compte !== AccountClassification::forNumber($root)) {
                    throw ValidationException::withMessages(['comptesTva' => 'Les comptes comptables TVA 4455 et 3455 de votre espace sont requis et doivent être valides.']);
                }
            }
            $amounts = $this->calculate($ownerId, $data['periodeDebut'], $data['periodeFin'], $accounts);
            if ($amounts['tvaCollecteeCentimes'] !== $data['tvaFactureeAttendueCentimes']
                || $amounts['tvaDeductibleCentimes'] !== $data['tvaRecuperableAttendueCentimes']) {
                return response()->json(['code' => 'TVA_PREVIEW_CHANGED', ...$amounts], 409);
            }
            $snapshot = VatSnapshot::create([
                'user_id' => $ownerId,
                'periode_debut' => $data['periodeDebut'],
                'periode_fin' => $data['periodeFin'],
                'tva_collectee_centimes' => $amounts['tvaCollecteeCentimes'],
                'tva_deductible_centimes' => $amounts['tvaDeductibleCentimes'],
                'montant_net_centimes' => $amounts['montantNetCentimes'],
                'date_generation' => now(),
            ]);
            return response()->json($this->item($snapshot), 201);
        });
    }

    private function validateRequest(Request $request): array
    {
        $data = $request->isJson() ? $request->json()->all() : [];
        $dateMessage = 'La date doit être une date valide au format AAAA-MM-JJ, entre 1900 et 2099.';
        $amountMessage = 'Le montant attendu doit être un entier JSON signé exact dans la limite monétaire autorisée.';
        $validator = Validator::make($data, [
            'periodeDebut' => ['bail', 'present', 'required', 'string', 'date_format:Y-m-d', 'after_or_equal:1900-01-01', 'before_or_equal:2099-12-31'],
            'periodeFin' => ['bail', 'present', 'required', 'string', 'date_format:Y-m-d', 'after_or_equal:1900-01-01', 'before_or_equal:2099-12-31'],
            'tvaFactureeAttendueCentimes' => ['bail', 'present', 'required', 'integer:strict', 'min:'.(-self::MAX), 'max:'.self::MAX],
            'tvaRecuperableAttendueCentimes' => ['bail', 'present', 'required', 'integer:strict', 'min:'.(-self::MAX), 'max:'.self::MAX],
        ], [
            'present' => __('validation.required'),
            'periodeDebut' => $dateMessage, 'periodeFin' => $dateMessage,
            'tvaFactureeAttendueCentimes' => $amountMessage, 'tvaRecuperableAttendueCentimes' => $amountMessage,
        ]);
        $validator->after(function ($validator) use ($data) {
            foreach (array_diff(array_keys($data), array_keys($validator->getRules())) as $key) {
                $validator->errors()->add($key, 'Ce champ est géré par le serveur ou n’est pas pris en charge.');
            }
            if ($validator->errors()->hasAny(['periodeDebut', 'periodeFin'])) {
                return;
            }
            $start = DateTimeImmutable::createFromFormat('!Y-m-d', $data['periodeDebut']);
            if ($start->format('d') !== '01' || $data['periodeFin'] !== $start->format('Y-m-t')) {
                $validator->errors()->add('periodeFin', 'La période doit couvrir exactement un mois civil complet.');
            }
        });
        return $validator->validate();
    }

    /**
     * @param \Illuminate\Database\Eloquent\Collection<int, \App\Models\Account> $accounts
     * @return array{tvaCollecteeCentimes: int, tvaDeductibleCentimes: int, montantNetCentimes: int}
     */
    private function calculate(int $ownerId, string $start, string $end, $accounts): array
    {
        // Load history through the cutoff; ancestors added below are verification-only.
        $entriesThroughEnd = Entry::where('user_id', $ownerId)
            ->where('date_ecriture', '<=', $end)->orderBy('id')->get();
        foreach ($entriesThroughEnd as $entry) {
            if ($entry->validated_at === null && $entry->numero_ecriture !== null) {
                throw ValidationException::withMessages(['historique' => 'Les informations de validation du brouillon sont incohérentes.']);
            }
        }
        $entriesToVerify = $entriesThroughEnd->filter(fn (Entry $entry) => $entry->validated_at !== null)
            ->keyBy(fn (Entry $entry) => (string) $entry->getRawOriginal('id'));
        // Freeze eligibility before adding ancestors needed only for integrity checks.
        $movementEligibleIds = array_fill_keys($entriesToVerify->keys()->all(), true);
        $pending = $entriesToVerify->pluck('contrepassation_de_id')->filter()->map(fn ($id) => (string) $id)->all();
        while ($pending !== []) {
            $id = array_pop($pending);
            if ($entriesToVerify->has($id)) {
                continue;
            }
            $original = Entry::where('user_id', $ownerId)->whereKey($id)->first();
            if ($original === null) {
                throw ValidationException::withMessages(['historique' => 'L’écriture d’origine d’une contrepassation est indisponible.']);
            }
            $entriesToVerify->put($id, $original);
            if ($original->contrepassation_de_id !== null) {
                $pending[] = (string) $original->contrepassation_de_id;
            }
        }
        foreach ($entriesToVerify as $entry) {
            $seen = [];
            $cursor = $entry;
            while ($cursor->contrepassation_de_id !== null) {
                $cursorId = (string) $cursor->getRawOriginal('id');
                if (isset($seen[$cursorId])) {
                    throw ValidationException::withMessages(['historique' => 'La chaîne de contrepassation contient un cycle.']);
                }
                $seen[$cursorId] = true;
                $cursor = $entriesToVerify->get((string) $cursor->contrepassation_de_id);
                if ($cursor === null) {
                    throw ValidationException::withMessages(['historique' => 'L’écriture d’origine d’une contrepassation est indisponible.']);
                }
            }
        }
        $journals = Journal::where('user_id', $ownerId)->whereIn('id', $entriesToVerify->pluck('journal_id')->unique())
            ->orderBy('id')->get()->keyBy(fn (Journal $journal) => (string) $journal->getRawOriginal('id'));
        $lines = EntryLine::whereIn('entry_id', $entriesToVerify->keys()->all())
            ->orderBy('entry_id')->orderBy('ordre')->orderBy('id')->get()
            ->groupBy(fn (EntryLine $line) => (string) $line->getRawOriginal('entry_id'));
        $accountMap = $accounts->keyBy(fn (Account $account) => (string) $account->getRawOriginal('id'));
        $historicalDebitCentimes = 0;
        $billedDebit = $billedCredit = $recoverableDebit = $recoverableCredit = 0;
        foreach ($entriesToVerify as $id => $entry) {
            if ($entry->validated_at === null || AccountingRules::storedAmount($entry->numero_ecriture) === null
                || (int) $entry->numero_ecriture < 1) {
                throw ValidationException::withMessages(['historique' => 'Les informations de l’écriture validée sont invalides.']);
            }
            $entryLines = $lines->get((string) $id, collect());
            $totals = PersistedEntryIntegrity::check($entry, $journals->get((string) $entry->journal_id), $entryLines, $accountMap);
            if ($entry->contrepassation_de_id !== null) {
                $original = $entriesToVerify->get((string) $entry->contrepassation_de_id);
                if ($original === null) {
                    throw ValidationException::withMessages(['historique' => 'L’écriture d’origine d’une contrepassation est indisponible.']);
                }
                PersistedEntryIntegrity::checkInverse($entry, $entryLines, $original,
                    $lines->get((string) $original->getRawOriginal('id'), collect()));
            }
            if (! isset($movementEligibleIds[$id])) {
                continue;
            }
            // Checked entries balance, so one running total bounds both sides.
            $historicalDebitCentimes = $this->add($historicalDebitCentimes, $totals['debit']);
            // Only movements inside the requested month contribute to TVA.
            if ($entry->date_ecriture < $start) {
                continue;
            }
            foreach ($entryLines as $line) {
                $number = $accountMap->get((string) $line->account_id)->numero_compte;
                $debit = AccountingRules::storedAmount($line->debit_centimes);
                $credit = AccountingRules::storedAmount($line->credit_centimes);
                if (preg_match('/^4455[0-9]{0,6}$/D', $number)) {
                    $billedDebit = $this->add($billedDebit, $debit);
                    $billedCredit = $this->add($billedCredit, $credit);
                } elseif (preg_match('/^3455[0-9]{0,6}$/D', $number)) {
                    $recoverableDebit = $this->add($recoverableDebit, $debit);
                    $recoverableCredit = $this->add($recoverableCredit, $credit);
                }
            }
        }
        // Keep signed amounts: reversals can produce negative TVA.
        $billedNet = $billedCredit - $billedDebit;
        $recoverableNet = $recoverableDebit - $recoverableCredit;
        $netVat = $billedNet - $recoverableNet;
        if ($netVat < -self::MAX || $netVat > self::MAX) {
            throw ValidationException::withMessages(['capacite' => 'La TVA calculée dépasse la limite monétaire autorisée.']);
        }
        return ['tvaCollecteeCentimes' => $billedNet, 'tvaDeductibleCentimes' => $recoverableNet, 'montantNetCentimes' => $netVat];
    }

    private function add(int $total, int $amount): int
    {
        if ($amount < 0 || $amount > self::MAX - $total) {
            throw ValidationException::withMessages(['capacite' => 'L’historique des écritures validées dépasse la limite monétaire autorisée.']);
        }
        return $total + $amount;
    }

    private function item(VatSnapshot $snapshot): array
    {
        return [
            'id' => (string) $snapshot->getRawOriginal('id'),
            'utilisateurId' => (string) $snapshot->getRawOriginal('user_id'),
            'periodeDebut' => $snapshot->periode_debut,
            'periodeFin' => $snapshot->periode_fin,
            'tvaCollecteeCentimes' => (int) $snapshot->tva_collectee_centimes,
            'tvaDeductibleCentimes' => (int) $snapshot->tva_deductible_centimes,
            'montantNetCentimes' => (int) $snapshot->montant_net_centimes,
            'dateGeneration' => $snapshot->date_generation->toIso8601String(),
        ];
    }
}
