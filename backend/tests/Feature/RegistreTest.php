<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Journal;
use App\Models\User;
use App\Support\InitialLedger;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;
use RuntimeException;
use Tests\TestCase;

class RegistreTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;
    private array $accounts;
    private array $journals;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = User::factory()->create();
        InitialLedger::seed($this->owner);
        Sanctum::actingAs($this->owner);
        $this->refreshIds();
    }

    private function refreshIds(): void
    {
        $this->accounts = Account::where('user_id', $this->owner->id)->pluck('id', 'numero_compte')
            ->map(fn ($id) => (string) $id)->all();
        $this->journals = Journal::where('user_id', $this->owner->id)->pluck('id', 'code_journal')
            ->map(fn ($id) => (string) $id)->all();
    }

    private function draft(string $reference = 'DRAFT'): array
    {
        return $this->postJson('/api/ecritures', [
            'journalId' => $this->journals['VE'], 'dateEcriture' => '2026-12-01',
            'datePiece' => '2026-12-01', 'referencePiece' => $reference,
            'libelleEcriture' => $reference,
            'lignes' => [
                ['compteId' => $this->accounts['3421'], 'debitCentimes' => 120000, 'creditCentimes' => 0],
                ['compteId' => $this->accounts['7111'], 'debitCentimes' => 0, 'creditCentimes' => 100000],
                ['compteId' => $this->accounts['4455'], 'debitCentimes' => 0, 'creditCentimes' => 20000],
            ],
        ])->assertCreated()->json();
    }

    private function validate(array $entry): array
    {
        return $this->withHeaders(['If-Match' => '"'.$entry['revision'].'"'])
            ->postJson('/api/ecritures/'.$entry['id'].'/valider')->assertOk()->json();
    }

    private function reverse(array $original, string $reference): array
    {
        return $this->postJson('/api/ecritures/'.$original['id'].'/contrepasser', [
            'dateEcriture' => '2026-12-05', 'datePiece' => '2026-12-05',
            'libelleEcriture' => $reference, 'referencePiece' => $reference,
        ])->assertCreated()->json();
    }

    public function test_guest_and_new_owner_empty_register(): void
    {
        $result = $this->getJson('/api/registre')->assertOk()->json();
        $this->assertSame(['utilisateurId', 'comptes', 'journaux', 'ecritures'], array_keys($result));
        $this->assertSame((string) $this->owner->getRawOriginal('id'), $result['utilisateurId']);
        $this->assertCount(10, $result['comptes']);
        $this->assertCount(5, $result['journaux']);
        $this->assertSame([], $result['ecritures']);
        $this->assertSame($this->getJson('/api/comptes')->assertOk()->json(), $result['comptes']);
        $this->assertSame($this->getJson('/api/journaux')->assertOk()->json(), $result['journaux']);
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/registre')->assertUnauthorized();
    }

    public function test_expected_owner_rejects_stale_tab_before_profile_or_account_write(): void
    {
        $other = User::factory()->create();
        Sanctum::actingAs($other);
        $headers = ['X-Konta-Expected-User' => (string) $this->owner->getRawOriginal('id')];
        $this->withHeaders($headers)->patchJson('/api/user', ['nom' => 'Changed'])->assertStatus(409);
        $this->withHeaders($headers)->postJson('/api/comptes', [
            'numeroCompte' => '9999', 'libelleCompte' => 'Unexpected', 'typeCompte' => 'Actif',
        ])->assertStatus(409);
        $this->assertNotSame('Changed', $other->fresh()->name);
        $this->assertDatabaseMissing('accounts', ['user_id' => $other->id, 'numero_compte' => '9999']);
    }

    public function test_complete_lifecycle_dtos_and_owner_isolation(): void
    {
        $ordinary = $this->draft('ORDINARY');
        $validated = $this->validate($this->draft('VALIDATED'));
        $linkedDraft = $this->reverse($validated, 'LINKED-DRAFT');
        $otherValidated = $this->validate($this->draft('OTHER-VALIDATED'));
        $validatedReversal = $this->validate($this->reverse($otherValidated, 'VALIDATED-REVERSAL'));
        $legacyId = DB::table('entries')->insertGetId([
            'user_id' => $this->owner->id, 'journal_id' => $this->journals['OD'],
            'date_ecriture' => '2026-11-01', 'libelle_ecriture' => 'Inherited draft',
            'reference_piece' => 'LEGACY', 'date_piece' => null,
        ]);
        foreach ([
            [$this->accounts['5141'], 100, 0, 1], [$this->accounts['1117'], 0, 100, 2],
        ] as [$accountId, $debit, $credit, $order]) {
            DB::table('entry_lines')->insert([
                'entry_id' => $legacyId, 'user_id' => $this->owner->id,
                'account_id' => $accountId, 'debit_centimes' => $debit,
                'credit_centimes' => $credit, 'ordre' => $order,
            ]);
        }
        $foreign = User::factory()->create();
        InitialLedger::seed($foreign);
        Sanctum::actingAs($foreign);
        $foreignAccounts = Account::where('user_id', $foreign->id)->pluck('id', 'numero_compte');
        $foreignJournal = Journal::where('user_id', $foreign->id)->where('code_journal', 'OD')->value('id');
        $foreignEntry = $this->postJson('/api/ecritures', [
            'journalId' => (string) $foreignJournal, 'dateEcriture' => '2026-12-01',
            'libelleEcriture' => 'Foreign', 'referencePiece' => 'FOREIGN', 'datePiece' => '2026-12-01',
            'lignes' => [
                ['compteId' => (string) $foreignAccounts['5141'], 'debitCentimes' => 10, 'creditCentimes' => 0],
                ['compteId' => (string) $foreignAccounts['1117'], 'debitCentimes' => 0, 'creditCentimes' => 10],
            ],
        ])->assertCreated()->json();
        $foreignRegister = $this->getJson('/api/registre')->assertOk()->json();
        $this->assertCount(1, $foreignRegister['ecritures']);
        $this->assertSame($foreignEntry['id'], $foreignRegister['ecritures'][0]['id']);
        $this->getJson('/api/ecritures/'.$ordinary['id'])->assertNotFound();

        Sanctum::actingAs($this->owner);
        $register = $this->getJson('/api/registre')->assertOk()->json();
        $this->assertSame(['utilisateurId', 'comptes', 'journaux', 'ecritures'], array_keys($register));
        $this->assertSame((string) $this->owner->getRawOriginal('id'), $register['utilisateurId']);
        $this->assertCount(10, $register['comptes']);
        $this->assertCount(5, $register['journaux']);
        $this->assertCount(6, $register['ecritures']);
        $this->assertSame($this->getJson('/api/comptes')->assertOk()->json(), $register['comptes']);
        $this->assertSame($this->getJson('/api/journaux')->assertOk()->json(), $register['journaux']);
        $this->assertSame($this->getJson('/api/ecritures')->assertOk()->json(), $register['ecritures']);
        $this->assertNotContains($foreignEntry['id'], array_column($register['ecritures'], 'id'));
        $this->getJson('/api/ecritures/'.$foreignEntry['id'])->assertNotFound();
        foreach ($register['comptes'] as $account) {
            $this->assertSame(['id', 'numeroCompte', 'libelleCompte', 'typeCompte'], array_keys($account));
            $this->assertIsString($account['id']);
        }
        foreach ($register['journaux'] as $journal) {
            $this->assertSame(['id', 'codeJournal', 'libelleJournal', 'typeJournal'], array_keys($journal));
            $this->assertIsString($journal['id']);
        }
        $byId = collect($register['ecritures'])->keyBy('id');
        $this->assertNull($byId[$ordinary['id']]['validatedAt']);
        $this->assertNull($byId[$ordinary['id']]['numeroEcriture']);
        $this->assertNotNull($byId[$validated['id']]['validatedAt']);
        $this->assertSame($validated['id'], $byId[$linkedDraft['id']]['contrepassationDeId']);
        $this->assertNull($byId[$linkedDraft['id']]['validatedAt']);
        $this->assertNotNull($byId[$validatedReversal['id']]['validatedAt']);
        $this->assertSame($otherValidated['id'], $byId[$validatedReversal['id']]['contrepassationDeId']);
        $this->assertNull($byId[(string) $legacyId]['datePiece']);
        foreach ($register['ecritures'] as $item) {
            $this->assertSame([
                'id', 'utilisateurId', 'journalId', 'dateEcriture', 'libelleEcriture',
                'referencePiece', 'datePiece', 'numeroEcriture', 'validatedAt',
                'createdAt', 'updatedAt', 'contrepassationDeId', 'lignes', 'revision',
            ], array_keys($item));
            $this->assertSame((string) $this->owner->id, $item['utilisateurId']);
            $this->assertSame(range(1, count($item['lignes'])), array_column($item['lignes'], 'ordre'));
            foreach ($item['lignes'] as $line) {
                $this->assertSame(['id', 'compteId', 'debitCentimes', 'creditCentimes', 'ordre'], array_keys($line));
                $this->assertIsInt($line['debitCentimes']);
                $this->assertIsInt($line['creditCentimes']);
                $this->assertContains($line['compteId'], $this->accounts);
            }
            $detail = $this->getJson('/api/ecritures/'.$item['id'])->assertOk();
            $this->assertSame($item, $detail->json());
            $this->assertSame('"'.$item['revision'].'"', $detail->headers->get('ETag'));
        }
    }

    public function test_large_persistent_entry_id_stays_a_decimal_string(): void
    {
        $large = '9007199254740993';
        DB::table('entries')->insert([
            'id' => $large, 'user_id' => $this->owner->id, 'journal_id' => $this->journals['OD'],
            'date_ecriture' => '2026-12-01', 'libelle_ecriture' => 'Large ID',
            'reference_piece' => null, 'date_piece' => null,
        ]);
        foreach ([[$this->accounts['5141'], 100, 0, 1], [$this->accounts['1117'], 0, 100, 2]] as [$accountId, $debit, $credit, $order]) {
            DB::table('entry_lines')->insert([
                'entry_id' => $large, 'user_id' => $this->owner->id,
                'account_id' => $accountId, 'debit_centimes' => $debit,
                'credit_centimes' => $credit, 'ordre' => $order,
            ]);
        }
        $item = collect($this->getJson('/api/registre')->assertOk()->json('ecritures'))->firstWhere('id', $large);
        $this->assertSame($large, $item['id']);
        $this->assertSame($large, $this->getJson('/api/ecritures/'.$large)->assertOk()->json('id'));
    }

    public function test_required_read_failure_never_returns_partial_success(): void
    {
        Journal::retrieved(function () {
            throw new RuntimeException('Synthetic journal read failure.');
        });
        try {
            $this->getJson('/api/registre')->assertStatus(500);
        } finally {
            Journal::flushEventListeners();
        }
    }

    public function test_api_exceptions_hide_diagnostics_and_preserve_business_messages(): void
    {
        config(['app.debug' => true]);
        Exceptions::fake();
        $failure = new RuntimeException('Synthetic private SQL diagnostic');
        Route::get('/api/phase3-unexpected-error', fn () => throw $failure);
        $this->get('/api/phase3-unexpected-error')->assertStatus(500)->assertExactJson([
            'message' => 'Le serveur est momentanément indisponible.',
        ]);
        Exceptions::assertReported(fn (RuntimeException $exception) => $exception === $failure);
        foreach ([409, 422] as $status) {
            Route::get('/api/phase3-business-error', fn () => abort($status, 'Conflit comptable explicite.'));
            $this->get('/api/phase3-business-error')->assertStatus($status)->assertExactJson([
                'message' => 'Conflit comptable explicite.',
            ]);
        }
    }

    public function test_mismatched_account_classification_rejects_reads_without_repair(): void
    {
        $this->assertAccountReadIntegrityFailure(
            '3421',
            ['type_compte' => 'Passif'],
            'Données comptables incohérentes : le type enregistré d’un compte comptable ne correspond pas à son numéro.',
        );

        // A separate valid write still returns its committed result, despite read corruption.
        $this->postJson('/api/comptes', ['numeroCompte' => '3999', 'libelleCompte' => 'Synthétique'])
            ->assertCreated()->assertJsonPath('typeCompte', 'Actif');
        $this->assertDatabaseHas('accounts', ['user_id' => $this->owner->id, 'numero_compte' => '3999', 'type_compte' => 'Actif']);
    }

    public function test_invalid_persisted_account_number_rejects_reads_without_repair(): void
    {
        $this->assertAccountReadIntegrityFailure(
            '1111',
            ['numero_compte' => '9421'],
            'Données comptables incohérentes : le numéro d’un compte comptable est invalide.',
        );
    }

    private function assertAccountReadIntegrityFailure(string $number, array $changes, string $message): void
    {
        $this->draft();
        $id = $this->accounts[$number];
        DB::table('accounts')->where('id', $id)->update($changes);
        $before = (array) DB::table('accounts')->where('id', $id)->first();

        foreach (['/api/comptes', '/api/registre'] as $url) {
            $this->getJson($url)->assertUnprocessable()->assertExactJson([
                'message' => $message, 'errors' => ['comptes' => [$message]],
            ]);
            $this->assertSame($before, (array) DB::table('accounts')->where('id', $id)->first());
        }
    }

    public function test_query_read_failure_is_reported_and_returns_only_a_safe_503(): void
    {
        $entry = $this->draft();
        config(['app.debug' => true]);
        Exceptions::fake();
        $failure = new QueryException('synthetic', 'synthetic SQL with ?', ['synthetic private binding'],
            new RuntimeException('Synthetic internal database diagnostic.'));
        DB::shouldReceive('transaction')->times(3)->andThrow($failure);

        foreach (['/api/registre', '/api/ecritures', '/api/ecritures/'.$entry['id']] as $url) {
            $this->getJson($url)->assertStatus(503)->assertExactJson([
                'message' => 'Les données comptables sont temporairement indisponibles.',
            ]);
        }
        Exceptions::assertReported(fn (QueryException $exception) => $exception === $failure);
        Exceptions::assertReportedCount(3);
    }

    public function test_unsafe_mysql_read_isolation_is_refused_without_debug_details(): void
    {
        config(['app.debug' => true]);
        // Keep the configured session handler on its real connection before
        // replacing DB with a mock limited to the accounting read below.
        $this->app->make('session')->driver();
        DB::shouldReceive('transaction')->once()->andReturnUsing(fn ($read) => $read());
        DB::shouldReceive('getDriverName')->once()->andReturn('mysql');
        DB::shouldReceive('selectOne')->once()->with('SELECT @@session.transaction_isolation AS isolation_level')
            ->andReturn((object) ['isolation_level' => 'READ-COMMITTED']);

        $this->getJson('/api/registre')->assertStatus(503)->assertExactJson([
            'message' => 'Une lecture cohérente des données comptables est indisponible.',
        ]);
    }
}
