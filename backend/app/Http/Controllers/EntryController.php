<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Models\Entry;
use App\Models\Journal;
use App\Models\User;
use App\Support\AccountingRules;
use App\Support\AccountingDto;
use App\Support\AccountingRead;
use App\Support\PersistedEntryIntegrity;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class EntryController extends Controller
{
    private const MAX = AccountingRules::MAX;

    public function index(Request $request)
    {
        return AccountingRead::consistent(fn () => Entry::where('user_id', $request->user()->id)
            ->with('lines')->orderBy('date_ecriture')->orderBy('id')->get()
            ->map(fn (Entry $entry) => AccountingDto::entry($entry))->all());
    }

    public function show(Request $request, string $entry)
    {
        $item = AccountingRead::consistent(fn () => AccountingDto::entry(
            $this->owned($request, $entry)->load('lines')));
        return response()->json($item)->header('ETag', '"'.$item['revision'].'"');
    }

    public function store(Request $request)
    {
        $entry = DB::transaction(function () use ($request) {
            $this->lockOwner($request);
            $data = $this->validated($request);
            $this->lockDependencies($request, $data);
            $entry = new Entry($this->columns($data));
            $entry->user_id = $request->user()->id;
            $entry->save();
            $this->replaceLines($entry, $data['lignes']);
            return $entry->load('lines');
        });
        return response()->json(AccountingDto::entry($entry), 201);
    }

    public function update(Request $request, string $entry)
    {
        $entry = DB::transaction(function () use ($request, $entry) {
            $this->lockOwner($request);
            $model = $this->owned($request, $entry, true);
            $this->requireDraft($model);
            $this->requireRevision($request, $model);
            $linked = $model->contrepassation_de_id !== null;
            $data = $linked ? $this->validatedMetadata($request, true) : $this->validated($request);
            if ($linked) {
                Journal::where('user_id', $request->user()->id)
                    ->whereKey($data['journalId'])->lockForUpdate()->firstOrFail();
            } else {
                $this->lockDependencies($request, $data);
            }
            $model->fill($this->columns($data));
            if (! $linked) {
                $model->updateTimestamps();
            }
            $model->save();
            if (! $linked) {
                $this->replaceLines($model, $data['lignes']);
            }
            return $model->load('lines');
        });
        return AccountingDto::entry($entry);
    }

    public function destroy(Request $request, string $entry)
    {
        DB::transaction(function () use ($request, $entry) {
            $this->lockOwner($request);
            $model = $this->owned($request, $entry, true);
            $this->requireDraft($model);
            $this->requireRevision($request, $model);
            $model->delete();
        });
        return response()->noContent();
    }

    public function reverse(Request $request, string $entry)
    {
        try {
            $reversal = DB::transaction(function () use ($request, $entry) {
                $this->lockOwner($request);
                $original = $this->owned($request, $entry);
                $data = $this->validatedMetadata($request, false);
                $journalId = $data['journalId'] ?? Journal::where('user_id', $request->user()->id)
                    ->where('code_journal', 'OD')->value('id');
                abort_if($journalId === null, 409, 'Le journal OD est indisponible.');
                $journals = Journal::where('user_id', $request->user()->id)
                    ->whereIn('id', [$original->journal_id, $journalId])
                    ->orderBy('id')->lockForUpdate()->get();
                abort_unless($journals->count() === count(array_unique([(string) $original->journal_id, (string) $journalId])), 409);
                $original = $this->owned($request, $entry, true);
                abort_if($original->validated_at === null
                    || AccountingRules::storedAmount($original->numero_ecriture) === null
                    || (int) $original->numero_ecriture < 1, 409, 'Seules les écritures validées peuvent être contrepassées.');
                abort_if(Entry::where('contrepassation_de_id', $original->id)->exists(), 409, 'Une contrepassation directe existe déjà.');
                $lines = $original->lines()->reorder()->orderBy('ordre')->orderBy('id')->lockForUpdate()->get();
                $accountIds = $lines->pluck('account_id')->unique()->values()->all();
                $accounts = Account::where('user_id', $request->user()->id)
                    ->whereIn('id', $accountIds)->orderBy('id')->lockForUpdate()->get()
                    ->keyBy(fn (Account $account) => (string) $account->getRawOriginal('id'));
                PersistedEntryIntegrity::check($original, $journals->firstWhere('id', $original->journal_id), $lines, $accounts);
                $data['journalId'] = (string) $journalId;
                $reversal = new Entry($this->columns($data));
                $reversal->user_id = $request->user()->id;
                $reversal->contrepassation_de_id = $original->id;
                $reversal->save();
                foreach ($lines as $line) {
                    $inverse = $reversal->lines()->make([
                        'account_id' => $line->account_id,
                        'debit_centimes' => $line->credit_centimes,
                        'credit_centimes' => $line->debit_centimes,
                    ]);
                    $inverse->user_id = $reversal->user_id;
                    $inverse->ordre = $line->ordre;
                    $inverse->save();
                }
                return $reversal->load('lines');
            });
            return response()->json(AccountingDto::entry($reversal), 201);
        } catch (QueryException $exception) {
            $driverCode = $exception->errorInfo[1] ?? null;
            if (in_array($driverCode, [1062, 1205, 1213], true)
                || ($driverCode === 19 && str_contains($exception->getMessage(), 'entries.contrepassation_de_id'))) {
                return response()->json(['message' => 'Une contrepassation directe existe déjà ou entre en conflit avec une autre modification comptable.'], 409);
            }
            throw $exception;
        }
    }

    public function validateEntry(Request $request, string $entry)
    {
        try {
            return DB::transaction(function () use ($request, $entry) {
                $this->lockOwner($request);
                abort_unless(AccountingRules::isCanonicalId($entry), 404);

                // Verify the complete header chain after the owner lock, retaining
                // all ancestor journal/header locks in ascending ID order.
                $chainIds = [];
                $journalIds = [];
                $nextId = $entry;
                while ($nextId !== null) {
                    abort_if(in_array((string) $nextId, $chainIds, true), 422, 'La chaîne de contrepassation contient un cycle.');
                    $snapshot = Entry::where('user_id', $request->user()->id)
                        ->whereKey($nextId)->first(['id', 'journal_id', 'contrepassation_de_id']);
                    abort_if($snapshot === null, $nextId === $entry ? 404 : 422, 'L’écriture d’origine de la contrepassation est indisponible.');
                    $chainIds[] = (string) $snapshot->id;
                    $journalIds[] = (string) $snapshot->journal_id;
                    $nextId = $snapshot->contrepassation_de_id;
                }
                $journals = Journal::where('user_id', $request->user()->id)
                    ->whereIn('id', $journalIds)->orderBy('id')->lockForUpdate()->get()
                    ->keyBy(fn (Journal $journal) => (string) $journal->getRawOriginal('id'));
                $lockedEntries = Entry::where('user_id', $request->user()->id)
                    ->whereIn('id', $chainIds)->orderBy('id')->lockForUpdate()->get()
                    ->keyBy(fn (Entry $locked) => (string) $locked->getRawOriginal('id'));
                $candidate = $lockedEntries->get((string) $entry);
                abort_if($candidate === null, 404);
                foreach ($chainIds as $index => $chainId) {
                    $node = $lockedEntries->get($chainId);
                    abort_if($node === null || (string) ($node->contrepassation_de_id ?? '') !== ($chainIds[$index + 1] ?? ''), 422,
                        'Le lien de contrepassation a changé ou est invalide.');
                    if ($index > 0) {
                        abort_if($node->validated_at === null
                            || AccountingRules::storedAmount($node->numero_ecriture) === null
                            || (int) $node->numero_ecriture < 1, 422,
                            'L’écriture d’origine de la contrepassation doit être validée.');
                    }
                }
                $candidateJournal = $journals->get((string) $candidate->journal_id);
                // Detail checks concern the candidate and its direct original only.
                // TVA separately verifies the full relevant validated history.
                $detailEntryIds = array_slice($chainIds, 0, 2);
                $localLines = \App\Models\EntryLine::whereIn('entry_id', $detailEntryIds)
                    ->orderBy('entry_id')->orderBy('ordre')->orderBy('id')->lockForUpdate()->get();
                $candidateLines = $localLines->where('entry_id', $candidate->id)->values();
                $accountIds = $candidateLines->pluck('account_id')->unique()->values()->all();
                $accounts = Account::where('user_id', $request->user()->id)
                    ->whereIn('id', $accountIds)->orderBy('id')->lockForUpdate()->get()
                    ->keyBy(fn (Account $account) => (string) $account->getRawOriginal('id'));
                $candidate->setRelation('lines', $candidateLines);

                // Check revision and lifecycle before validating accounting details.
                $this->requireRevision($request, $candidate);
                if ($request->all() !== []) {
                    throw ValidationException::withMessages(['entry' => 'La validation n’accepte aucun champ modifiable.']);
                }
                if ($candidate->validated_at !== null) {
                    if ($candidate->numero_ecriture === null
                        || AccountingRules::storedAmount($candidate->numero_ecriture) === null
                        || (int) $candidate->numero_ecriture < 1) {
                        throw ValidationException::withMessages(['numeroEcriture' => 'L’état enregistré de l’écriture validée est incohérent.']);
                    }
                    return AccountingDto::entry($candidate);
                }
                if ($candidate->numero_ecriture !== null) {
                    throw ValidationException::withMessages(['numeroEcriture' => 'L’état enregistré du brouillon est incohérent.']);
                }
                // Verify the candidate and its direct inverse before capacity and numbering.
                $candidateTotals = PersistedEntryIntegrity::check($candidate, $candidateJournal, $candidateLines, $accounts);
                if (count($chainIds) > 1) {
                    $original = $lockedEntries->get($chainIds[1]);
                    $originalLines = $localLines->where('entry_id', $original->id)->values();
                    PersistedEntryIntegrity::check($original, $journals->get((string) $original->journal_id), $originalLines, $accounts);
                    PersistedEntryIntegrity::checkInverse($candidate, $candidateLines, $original, $originalLines);
                }
                $this->checkHistoricalCapacity($request->user()->id, $candidateTotals['debit'], $candidateTotals['credit']);

                $lastValidatedEntry = Entry::where('journal_id', $candidateJournal->id)
                    ->whereNotNull('validated_at')
                    ->whereNotNull('numero_ecriture')
                    ->orderByDesc('numero_ecriture')->lockForUpdate()->first(['numero_ecriture']);
                $lastNumber = $lastValidatedEntry === null ? 0 : AccountingRules::storedAmount($lastValidatedEntry->numero_ecriture);
                if ($lastNumber === null || ($lastValidatedEntry !== null && $lastNumber < 1) || $lastNumber >= self::MAX) {
                    throw ValidationException::withMessages(['numeroEcriture' => 'Impossible d’attribuer un numéro définitif dans ce journal.']);
                }

                $candidate->numero_ecriture = $lastNumber + 1;
                $candidate->validated_at = now();
                $candidate->save();
                return AccountingDto::entry($candidate);
            });
        } catch (QueryException $exception) {
            $driverCode = $exception->errorInfo[1] ?? null;
            if (in_array($driverCode, [1062, 1205, 1213], true)
                || ($driverCode === 19 && str_contains($exception->getMessage(), 'entries.journal_id'))) {
                return response()->json(['message' => 'La validation entre en conflit avec une autre modification comptable.'], 409);
            }
            throw $exception;
        }
    }

    private function lockOwner(Request $request): void
    {
        User::whereKey($request->user()->id)->lockForUpdate()->firstOrFail();
    }

    private function owned(Request $request, string $id, bool $lock = false): Entry
    {
        abort_unless(AccountingRules::isCanonicalId($id), 404);
        $query = Entry::where('user_id', $request->user()->id)->where('id', $id);
        if ($lock) {
            $query->lockForUpdate();
        }
        return $query->firstOrFail();
    }

    private function requireDraft(Entry $entry): void
    {
        abort_if($entry->validated_at !== null, 409, 'Une écriture validée ne peut plus être modifiée.');
    }

    private function requireRevision(Request $request, Entry $entry): void
    {
        $header = $request->header('If-Match');
        if ($header === null || $header === '') {
            abort(428, 'La révision de l’écriture est requise dans l’en-tête If-Match.');
        }
        if (! is_string($header)) {
            abort(412, 'Cette version de l’écriture ne peut pas être confirmée. Actualisez-la.');
        }
        if (preg_match('/^"([0-9a-f]{64})"$/D', $header, $matches) !== 1) {
            abort(412, 'Cette version de l’écriture ne peut pas être confirmée. Actualisez-la.');
        }
        $current = AccountingDto::entry($entry->loadMissing('lines'))['revision'];
        if (! hash_equals($current, $matches[1])) {
            abort(412, 'La révision de l’écriture a changé. Rechargez-la avant de continuer.');
        }
    }

    private function checkHistoricalCapacity(int $ownerId, int $candidateDebit, int $candidateCredit): void
    {
        $debit = 0;
        $credit = 0;
        $history = DB::table('entry_lines as l')
            ->join('entries as e', 'e.id', '=', 'l.entry_id')
            ->where('e.user_id', $ownerId)
            ->whereNotNull('e.validated_at')
            ->orderBy('l.id')
            ->select('l.debit_centimes', 'l.credit_centimes')
            ->cursor();
        foreach ($history as $line) {
            $d = AccountingRules::storedAmount($line->debit_centimes);
            $c = AccountingRules::storedAmount($line->credit_centimes);
            if ($d === null || $c === null || $d > self::MAX - $debit || $c > self::MAX - $credit) {
                throw ValidationException::withMessages(['capacite' => 'L’historique des écritures validées dépasse la limite monétaire autorisée.']);
            }
            $debit += $d;
            $credit += $c;
        }
        if ($candidateDebit > self::MAX - $debit || $candidateCredit > self::MAX - $credit) {
            throw ValidationException::withMessages(['capacite' => 'La validation dépasserait la limite monétaire autorisée.']);
        }
    }

    private function validatedMetadata(Request $request, bool $requireJournal): array
    {
        $allowed = ['journalId', 'dateEcriture', 'libelleEcriture', 'referencePiece', 'datePiece'];
        $unexpected = array_diff(array_keys($request->all()), $allowed);
        if ($unexpected !== []) {
            throw ValidationException::withMessages([array_values($unexpected)[0] => 'Seules les informations d’en-tête de la contrepassation peuvent être fournies.']);
        }
        $idRule = $this->canonicalIdRule();
        $data = Validator::make($request->all(), [
            ...AccountingRules::entryFieldRules(false),
            'journalId' => [$requireJournal ? 'required' : 'sometimes', $idRule,
                Rule::exists('journals', 'id')->where('user_id', $request->user()->id)],
        ])->validate();
        if ($this->hasExplicitBlankReference($request)) {
            throw ValidationException::withMessages(['referencePiece' => __('validation.required', ['attribute' => __('validation.attributes.referencePiece')])]);
        }
        return $data;
    }

    private function validated(Request $request): array
    {
        $userId = $request->user()->id;
        $idRule = $this->canonicalIdRule();
        $validator = Validator::make($request->all(), [
            ...AccountingRules::entryFieldRules(false),
            'journalId' => ['required', $idRule, Rule::exists('journals', 'id')->where('user_id', $userId)],
            'lignes' => ['required', 'array', 'list', 'min:2'],
            'lignes.*' => ['required', 'array:compteId,debitCentimes,creditCentimes'],
            'lignes.*.compteId' => ['required', $idRule, Rule::exists('accounts', 'id')->where('user_id', $userId)],
            'lignes.*.debitCentimes' => ['required', 'integer:strict', 'min:0', 'max:'.self::MAX],
            'lignes.*.creditCentimes' => ['required', 'integer:strict', 'min:0', 'max:'.self::MAX],
        ]);
        $validator->after(function ($validator) use ($request) {
            foreach (array_diff(array_keys($request->all()), array_keys($validator->getRules())) as $field) {
                $validator->addFailure($field, 'Missing');
            }
            if ($validator->errors()->any()) {
                return;
            }
            if ($this->hasExplicitBlankReference($request)) {
                $validator->errors()->add('referencePiece', __('validation.required', ['attribute' => __('validation.attributes.referencePiece')]));
            }
            foreach (AccountingRules::inspectLines($request->input('lignes'))['errors'] as $field => $message) {
                $validator->errors()->add($field, $message);
            }
        });
        return $validator->validate();
    }

    private function hasExplicitBlankReference(Request $request): bool
    {
        // Raw JSON distinguishes an explicit blank from middleware-converted null.
        $raw = json_decode($request->getContent(), true);
        $reference = is_array($raw) ? ($raw['referencePiece'] ?? null) : $request->input('referencePiece');
        return is_string($reference) && trim($reference) === '';
    }

    private function canonicalIdRule(): \Closure
    {
        return function ($attribute, $value, $fail) {
            if (! AccountingRules::isCanonicalId($value)) {
                $fail('L’identifiant du champ '.$attribute.' doit être un entier décimal canonique.');
            }
        };
    }

    private function lockDependencies(Request $request, array $data): void
    {
        Journal::where('user_id', $request->user()->id)->where('id', $data['journalId'])->lockForUpdate()->firstOrFail();
        $ids = collect($data['lignes'])->pluck('compteId')->unique()->values()->all();
        $accounts = Account::where('user_id', $request->user()->id)->whereIn('id', $ids)
            ->orderBy('id')->lockForUpdate()->get();
        abort_unless($accounts->count() === count($ids), 422, 'Un compte comptable est indisponible.');
    }

    private function columns(array $data): array
    {
        return [
            'journal_id' => $data['journalId'],
            'date_ecriture' => $data['dateEcriture'],
            'libelle_ecriture' => trim($data['libelleEcriture']),
            'reference_piece' => isset($data['referencePiece']) ? trim($data['referencePiece']) : null,
            'date_piece' => $data['datePiece'] ?? null,
        ];
    }

    private function replaceLines(Entry $entry, array $lines): void
    {
        $entry->lines()->delete();
        foreach ($lines as $index => $line) {
            $row = $entry->lines()->make([
                'account_id' => $line['compteId'],
                'debit_centimes' => $line['debitCentimes'],
                'credit_centimes' => $line['creditCentimes'],
            ]);
            $row->user_id = $entry->user_id;
            $row->ordre = $index + 1;
            $row->save();
        }
        $entry->unsetRelation('lines');
    }

}
