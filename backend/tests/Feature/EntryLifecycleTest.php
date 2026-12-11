<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\EntryLine;
use App\Models\Journal;
use App\Models\User;
use App\Support\InitialLedger;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EntryLifecycleTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;
    private array $accounts;
    private string $journal;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = User::factory()->create();
        InitialLedger::seed($this->owner);
        Sanctum::actingAs($this->owner);
        $this->accounts = Account::where('user_id', $this->owner->id)->pluck('id', 'numero_compte')
            ->map(fn ($id) => (string) $id)->all();
        $this->journal = (string) Journal::where('user_id', $this->owner->id)->where('code_journal', 'OD')->value('id');
    }

    private function payload(): array
    {
        return [
            'journalId' => $this->journal,
            'dateEcriture' => '2026-12-01',
            'libelleEcriture' => 'Synthetic draft',
            'lignes' => [
                ['compteId' => $this->accounts['5141'], 'debitCentimes' => 120000, 'creditCentimes' => 0],
                ['compteId' => $this->accounts['3421'], 'debitCentimes' => 0, 'creditCentimes' => 120000],
            ],
        ];
    }

    public function test_unknown_entry_fields_are_rejected_without_changing_the_draft(): void
    {
        $this->postJson('/api/ecritures', [...$this->payload(), 'unexpected' => null])
            ->assertUnprocessable()->assertJsonValidationErrors('unexpected');
        $this->assertDatabaseCount('entries', 0);
        $draft = $this->create();
        $this->withHeaders($this->etag($draft))->putJson('/api/ecritures/'.$draft['id'], [
            ...$this->payload(), 'unexpected' => ['nested' => true],
        ])->assertUnprocessable()->assertJsonValidationErrors('unexpected');
        $this->assertSame($draft, $this->getJson('/api/ecritures/'.$draft['id'])->assertOk()->json());
    }

    private function create(array $changes = []): array
    {
        return $this->postJson('/api/ecritures', [...$this->payload(), ...$changes])->assertCreated()->json();
    }

    private function etag(array $entry): array
    {
        return ['If-Match' => '"'.$entry['revision'].'"'];
    }

    public function test_draft_contract_revision_and_atomic_update_delete(): void
    {
        $saved = $this->create(['referencePiece' => null]);
        $this->assertSame([
            'id', 'utilisateurId', 'journalId', 'dateEcriture', 'libelleEcriture',
            'referencePiece', 'datePiece', 'numeroEcriture', 'validatedAt', 'createdAt',
            'updatedAt', 'contrepassationDeId', 'lignes', 'revision',
        ], array_keys($saved));
        $this->assertIsString($saved['id']);
        $this->assertNull($saved['referencePiece']);
        $this->assertNull($saved['datePiece']);
        $this->assertNull($saved['numeroEcriture']);
        $this->assertNull($saved['validatedAt']);
        $this->assertNotNull($saved['createdAt']);
        $this->assertSame([1, 2], array_column($saved['lignes'], 'ordre'));
        $read = $this->getJson('/api/ecritures/'.$saved['id'])->assertOk();
        $this->assertSame('"'.$saved['revision'].'"', $read->headers->get('ETag'));
        $this->assertContains('ETag', config('cors.exposed_headers'));
        $this->assertSame($saved['revision'], $read->json('revision'));
        $this->assertSame($saved['revision'], $this->getJson('/api/ecritures')->json('0.revision'));

        $this->putJson('/api/ecritures/'.$saved['id'], $this->payload())->assertStatus(428);
        $this->withHeaders(['If-Match' => '*'])->putJson('/api/ecritures/'.$saved['id'], $this->payload())->assertStatus(412);
        $updated = $this->withHeaders($this->etag($saved))
            ->putJson('/api/ecritures/'.$saved['id'], [
                ...$this->payload(), 'referencePiece' => 'DOC-1', 'datePiece' => '2026-12-01',
                'lignes' => [
                    ['compteId' => $this->accounts['5141'], 'debitCentimes' => 2500, 'creditCentimes' => 0],
                    ['compteId' => $this->accounts['3421'], 'debitCentimes' => 0, 'creditCentimes' => 2500],
                ],
            ])->assertOk()->json();
        $this->assertNotSame($saved['revision'], $updated['revision']);
        $this->assertSame(2500, $updated['lignes'][0]['debitCentimes']);
        $this->withHeaders($this->etag($saved))->putJson('/api/ecritures/'.$saved['id'], $this->payload())->assertStatus(412);
        $this->withHeaders($this->etag($saved))->deleteJson('/api/ecritures/'.$saved['id'])->assertStatus(412);
        $this->assertSame($updated['revision'], $this->getJson('/api/ecritures/'.$saved['id'])->json('revision'));
        $this->withHeaders($this->etag($updated))->deleteJson('/api/ecritures/'.$saved['id'])->assertNoContent();
        $this->getJson('/api/ecritures/'.$saved['id'])->assertNotFound();
        $this->assertSame(0, DB::table('entry_lines')->where('entry_id', $saved['id'])->count());
    }

    public function test_validation_and_atomic_failure(): void
    {
        $bad = [
            ['lignes' => [
                ['compteId' => $this->accounts['5141'], 'debitCentimes' => 100, 'creditCentimes' => 0],
                ['compteId' => $this->accounts['5141'], 'debitCentimes' => 0, 'creditCentimes' => 100],
            ]],
            ['lignes' => [
                ['compteId' => $this->accounts['5141'], 'debitCentimes' => 100, 'creditCentimes' => 0],
                ['compteId' => $this->accounts['3421'], 'debitCentimes' => 0, 'creditCentimes' => 99],
            ]],
            ['lignes' => [
                ['compteId' => $this->accounts['5141'], 'debitCentimes' => 0, 'creditCentimes' => 0],
                ['compteId' => $this->accounts['3421'], 'debitCentimes' => 0, 'creditCentimes' => 100],
            ]],
            ['lignes' => [
                ['compteId' => $this->accounts['5141'], 'debitCentimes' => 100, 'creditCentimes' => 100],
                ['compteId' => $this->accounts['3421'], 'debitCentimes' => 0, 'creditCentimes' => 100],
            ]],
            ['lignes' => [
                ['compteId' => $this->accounts['5141'], 'debitCentimes' => '100', 'creditCentimes' => 0],
                ['compteId' => $this->accounts['3421'], 'debitCentimes' => 0, 'creditCentimes' => 100],
            ]],
            ['lignes' => [
                ['compteId' => $this->accounts['5141'], 'debitCentimes' => 100.5, 'creditCentimes' => 0],
                ['compteId' => $this->accounts['3421'], 'debitCentimes' => 0, 'creditCentimes' => 100],
            ]],
            ['lignes' => [
                ['compteId' => $this->accounts['5141'], 'debitCentimes' => 9007199254740991, 'creditCentimes' => 0],
                ['compteId' => $this->accounts['5141'], 'debitCentimes' => 1, 'creditCentimes' => 0],
                ['compteId' => $this->accounts['3421'], 'debitCentimes' => 0, 'creditCentimes' => 9007199254740991],
            ]],
            ['dateEcriture' => '2026-02-30'],
            ['dateEcriture' => '2100-01-01'],
            ['libelleEcriture' => '   '],
            ['referencePiece' => '   '],
            ['numeroEcriture' => 1],
            ['validatedAt' => null],
            ['user_id' => $this->owner->id],
            ['lignes' => [[...$this->payload()['lignes'][0], 'ordre' => 1], $this->payload()['lignes'][1]]],
        ];
        foreach ($bad as $index => $change) {
            $response = $this->postJson('/api/ecritures', [...$this->payload(), ...$change]);
            $this->assertSame(422, $response->status(), 'Invalid payload case '.$index.' was accepted.');
            if ($index === 1) {
                $response->assertJsonPath('errors.equilibre.0', 'Écriture déséquilibrée : les totaux du débit et du crédit doivent être égaux et strictement positifs.');
            }
        }
        $this->assertSame(0, DB::table('entries')->where('user_id', $this->owner->id)->count());
        $this->assertSame(0, DB::table('entry_lines')->where('user_id', $this->owner->id)->count());
    }

    public function test_lines_only_edit_updates_timestamp_and_failed_replacement_rolls_back(): void
    {
        $this->travelTo(now()->setDate(2026, 12, 8)->setTime(10, 0));
        $saved = $this->create();
        $changed = $this->payload();
        $changed['lignes'][0]['debitCentimes'] = 2500;
        $changed['lignes'][1]['creditCentimes'] = 2500;
        $this->travel(5)->seconds();
        $updated = $this->withHeaders($this->etag($saved))
            ->putJson('/api/ecritures/'.$saved['id'], $changed)->assertOk()->json();
        $this->assertSame(now()->toIso8601String(), $updated['updatedAt']);
        $this->assertSame($saved['createdAt'], $updated['createdAt']);
        $this->assertNotSame($saved['updatedAt'], $updated['updatedAt']);
        $this->assertNotSame($saved['revision'], $updated['revision']);
        $this->assertSame(2500, $updated['lignes'][0]['debitCentimes']);
        $this->assertSame(2500, $updated['lignes'][1]['creditCentimes']);
        $this->withHeaders($this->etag($saved))->putJson('/api/ecritures/'.$saved['id'], $changed)->assertStatus(412);

        $headerBefore = DB::table('entries')->where('id', $saved['id'])->first();
        $linesBefore = DB::table('entry_lines')->where('entry_id', $saved['id'])->orderBy('ordre')->get()->all();
        $attempts = 0;
        EntryLine::creating(function () use (&$attempts) {
            if (++$attempts === 2) {
                throw new \RuntimeException('Synthetic second replacement line failure.');
            }
        });
        try {
            $this->travel(5)->seconds();
            $this->withHeaders($this->etag($updated))->putJson('/api/ecritures/'.$saved['id'], $this->payload())->assertStatus(500);
        } finally {
            EntryLine::flushEventListeners();
            $this->travelBack();
        }
        $this->assertSame(2, $attempts);
        $this->assertEquals($headerBefore, DB::table('entries')->where('id', $saved['id'])->first());
        $this->assertEquals($linesBefore, DB::table('entry_lines')->where('entry_id', $saved['id'])->orderBy('ordre')->get()->all());
        $this->assertSame($updated, $this->getJson('/api/ecritures/'.$saved['id'])->assertOk()->json());
    }

    public function test_exact_identifier_types_ranges_and_route_contracts(): void
    {
        $payload = $this->payload();
        $payload['journalId'] = (int) $this->journal;
        foreach ($payload['lignes'] as &$line) {
            $line['compteId'] = (int) $line['compteId'];
        }
        unset($line);
        $this->postJson('/api/ecritures', $payload)->assertCreated()->assertJsonPath('journalId', $this->journal);

        foreach ([0, -1, 1.0, true, false, [], null, '0', '01', '+1', '-1', '1.0', '1e0',
            9007199254740992, PHP_INT_MAX, '9223372036854775808'] as $invalid) {
            $payload['journalId'] = $invalid;
            $payload['lignes'][0]['compteId'] = $invalid;
            $this->postJson('/api/ecritures', $payload, [], JSON_PRESERVE_ZERO_FRACTION)
                ->assertUnprocessable()->assertJsonValidationErrors(['journalId', 'lignes.0.compteId']);
        }

        $payload = $this->payload();
        $payload['journalId'] = ' '.$this->journal.' ';
        $payload['lignes'][0]['compteId'] = ' '.$this->accounts['5141'].' ';
        $this->postJson('/api/ecritures', $payload)->assertCreated()
            ->assertJsonPath('journalId', $this->journal)->assertJsonPath('lignes.0.compteId', $this->accounts['5141']);

        $large = '9007199254740993';
        DB::table('accounts')->insert([
            'id' => $large, 'user_id' => $this->owner->id, 'numero_compte' => '3999',
            'libelle_compte' => 'Exact large ID', 'type_compte' => 'Actif',
        ]);
        $payload = $this->payload();
        $payload['lignes'][0]['compteId'] = $large;
        $this->postJson('/api/ecritures', $payload)->assertCreated()->assertJsonPath('lignes.0.compteId', $large);
        $this->putJson('/api/comptes/'.$large, ['numeroCompte' => '3999', 'libelleCompte' => 'Exact ID preserved'])
            ->assertOk()->assertJsonPath('id', $large);
        foreach (['0', '01', '+1', '-1', '1e0', '9223372036854775808'] as $invalid) {
            $this->getJson('/api/ecritures/'.$invalid)->assertNotFound();
        }
    }

    public function test_line_amounts_require_native_json_integers_on_the_correct_fields(): void
    {
        foreach (['debitCentimes', 'creditCentimes'] as $field) {
            foreach (['100', 100.0, true, false] as $invalid) {
                $payload = $this->payload();
                $payload['lignes'][0][$field] = $invalid;
                $response = $this->postJson('/api/ecritures', $payload, [], JSON_PRESERVE_ZERO_FRACTION)
                    ->assertUnprocessable()->assertJsonValidationErrors('lignes.0.'.$field);
                $label = $field === 'debitCentimes' ? 'débit' : 'crédit';
                $this->assertSame('Le champ '.$label.' en centimes doit être un entier.',
                    $response->json('errors')['lignes.0.'.$field][0]);
            }
            foreach ([-1, 9007199254740992, null, []] as $invalid) {
                $payload = $this->payload();
                $payload['lignes'][0][$field] = $invalid;
                $this->postJson('/api/ecritures', $payload)->assertUnprocessable()->assertJsonValidationErrors('lignes.0.'.$field);
            }
        }
        $payload = $this->payload();
        $payload['lignes'][0]['debitCentimes'] = 'EXPONENT';
        $raw = str_replace('"EXPONENT"', '1e0', json_encode($payload, JSON_THROW_ON_ERROR));
        $this->call('POST', '/api/ecritures', [], [], [], [
            'CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json',
        ], $raw)->assertUnprocessable()->assertJsonValidationErrors('lignes.0.debitCentimes');
        $this->assertDatabaseCount('entries', 0);
    }

    public function test_repeated_reference_and_account_are_allowed_with_two_distinct_accounts(): void
    {
        $payload = $this->payload();
        $payload['lignes'] = [
            ['compteId' => $this->accounts['5141'], 'debitCentimes' => 70, 'creditCentimes' => 0],
            ['compteId' => $this->accounts['5141'], 'debitCentimes' => 30, 'creditCentimes' => 0],
            ['compteId' => $this->accounts['3421'], 'debitCentimes' => 0, 'creditCentimes' => 100],
        ];
        $first = $this->postJson('/api/ecritures', [...$payload, 'referencePiece' => 'SHARED'])->assertCreated()->json();
        $second = $this->postJson('/api/ecritures', [...$payload, 'referencePiece' => 'SHARED'])->assertCreated()->json();
        $this->assertNotSame($first['id'], $second['id']);
        $this->assertSame([1, 2, 3], array_column($first['lignes'], 'ordre'));
    }

    public function test_exact_safe_monetary_limit_is_accepted(): void
    {
        $max = 9007199254740991;
        $saved = $this->create(['lignes' => [
            ['compteId' => $this->accounts['5141'], 'debitCentimes' => $max, 'creditCentimes' => 0],
            ['compteId' => $this->accounts['3421'], 'debitCentimes' => 0, 'creditCentimes' => $max],
        ]]);
        $this->assertSame($max, $saved['lignes'][0]['debitCentimes']);
    }

    public function test_foreign_ownership_and_validated_state_precede_if_match(): void
    {
        $draft = $this->create(['referencePiece' => 'VALID-DOC', 'datePiece' => '2026-12-01']);
        $this->postJson('/api/ecritures', [...$this->payload(), 'journalId' => '999999'])->assertUnprocessable();
        $other = User::factory()->create();
        InitialLedger::seed($other);
        $foreignAccount = (string) Account::where('user_id', $other->id)->firstOrFail()->id;
        $foreignJournal = (string) Journal::where('user_id', $other->id)->firstOrFail()->id;
        $this->postJson('/api/ecritures', [...$this->payload(), 'journalId' => $foreignJournal])->assertUnprocessable();
        $this->postJson('/api/ecritures', [...$this->payload(), 'lignes' => [
            ['compteId' => $foreignAccount, 'debitCentimes' => 100, 'creditCentimes' => 0],
            $this->payload()['lignes'][1],
        ]])->assertUnprocessable();

        DB::table('entries')->where('id', $draft['id'])->update(['numero_ecriture' => 1, 'validated_at' => '2026-12-01 12:00:00']);
        $this->putJson('/api/ecritures/'.$draft['id'], $this->payload())->assertStatus(409);
        $this->deleteJson('/api/ecritures/'.$draft['id'])->assertStatus(409);
        Sanctum::actingAs($other);
        $this->getJson('/api/ecritures/'.$draft['id'])->assertNotFound();
        $this->putJson('/api/ecritures/'.$draft['id'], $this->payload())->assertNotFound();
        $this->deleteJson('/api/ecritures/'.$draft['id'])->assertNotFound();
    }

    public function test_large_persisted_identifiers_remain_decimal_strings(): void
    {
        if (DB::getDriverName() !== 'mysql') {
            $this->markTestSkipped('Large unsigned identity fixture requires MySQL auto increment control.');
        }
        $large = '9007199254740993';
        DB::table('entries')->insert([
            'id' => $large, 'user_id' => $this->owner->id, 'journal_id' => $this->journal,
            'date_ecriture' => '2026-12-01', 'libelle_ecriture' => 'Large identity fixture',
            'reference_piece' => null, 'date_piece' => null,
        ]);
        DB::table('entry_lines')->insert([
            ['entry_id' => $large, 'user_id' => $this->owner->id, 'account_id' => $this->accounts['5141'],
                'debit_centimes' => 100, 'credit_centimes' => 0, 'ordre' => 1],
            ['entry_id' => $large, 'user_id' => $this->owner->id, 'account_id' => $this->accounts['3421'],
                'debit_centimes' => 0, 'credit_centimes' => 100, 'ordre' => 2],
        ]);
        $read = $this->getJson('/api/ecritures/'.$large)->assertOk()->json();
        $this->assertSame($large, $read['id']);
        $updated = $this->withHeaders(['If-Match' => '"'.$read['revision'].'"'])
            ->putJson('/api/ecritures/'.$large, $this->payload())->assertOk()->json();
        $this->assertSame($large, $updated['id']);
    }

    public function test_editing_a_legacy_draft_keeps_unknown_creation_time_null(): void
    {
        $id = DB::table('entries')->insertGetId([
            'user_id' => $this->owner->id, 'journal_id' => $this->journal,
            'date_ecriture' => '2026-01-05', 'reference_piece' => 'LEGACY-DOC',
            'libelle_ecriture' => 'Synthetic old draft',
        ]);
        DB::table('entry_lines')->insert([
            ['entry_id' => $id, 'user_id' => $this->owner->id, 'account_id' => $this->accounts['5141'],
                'debit_centimes' => 100, 'credit_centimes' => 0, 'ordre' => 1],
            ['entry_id' => $id, 'user_id' => $this->owner->id, 'account_id' => $this->accounts['3421'],
                'debit_centimes' => 0, 'credit_centimes' => 100, 'ordre' => 2],
        ]);
        $read = $this->getJson('/api/ecritures/'.$id)->assertOk()->json();
        $this->assertNull($read['createdAt']);
        $this->assertNull($read['updatedAt']);
        $updated = $this->withHeaders(['If-Match' => '"'.$read['revision'].'"'])
            ->putJson('/api/ecritures/'.$id, $this->payload())->assertOk()->json();
        $this->assertNull($updated['createdAt']);
        $this->assertNotNull($updated['updatedAt']);
    }

    public function test_mysql_lifecycle_uniqueness_ownership_and_delete_constraints(): void
    {
        if (DB::getDriverName() !== 'mysql') {
            $this->markTestSkipped('MySQL CHECK and foreign-key behavior is verified on the isolated MySQL engine.');
        }
        $first = $this->create();
        $second = $this->create();
        $this->assertSame(2, DB::table('entries')->whereNull('numero_ecriture')->count());
        $reject = function (callable $write, string $name) {
            try {
                $write();
                $this->fail('MySQL accepted a violation of '.$name);
            } catch (QueryException $e) {
                $this->assertStringContainsString($name, $e->getMessage());
            }
        };
        $reject(fn () => DB::table('entries')->where('id', $first['id'])->update(['numero_ecriture' => 1]), 'entries_lifecycle_chk');
        $reject(fn () => DB::table('entries')->where('id', $first['id'])->update(['validated_at' => '2026-12-01 12:00:00']), 'entries_lifecycle_chk');
        $reject(fn () => DB::table('entries')->where('id', $first['id'])->update(['reference_piece' => '   ']), 'entries_lifecycle_chk');
        $reject(fn () => DB::table('entries')->where('id', $first['id'])->update(['date_piece' => '2100-01-01']), 'entries_lifecycle_chk');
        $reject(fn () => DB::table('entries')->where('id', $first['id'])->update([
            'reference_piece' => 'DOC', 'date_piece' => '2026-12-01',
            'validated_at' => '2026-12-01 12:00:00', 'numero_ecriture' => 0,
        ]), 'entries_lifecycle_chk');
        $reject(fn () => DB::table('entries')->where('id', $first['id'])->update([
            'reference_piece' => 'DOC', 'date_piece' => '2026-12-01',
            'validated_at' => '2026-12-01 12:00:00', 'numero_ecriture' => 9007199254740992,
        ]), 'entries_lifecycle_chk');
        DB::table('entries')->where('id', $first['id'])->update([
            'reference_piece' => 'DOC', 'date_piece' => '2026-12-01',
            'validated_at' => '2026-12-01 12:00:00', 'numero_ecriture' => 1,
        ]);
        $reject(fn () => DB::table('entries')->where('id', $second['id'])->update([
            'reference_piece' => 'DOC', 'date_piece' => '2026-12-01',
            'validated_at' => '2026-12-01 12:00:00', 'numero_ecriture' => 1,
        ]), 'entries_journal_number_unique');
        $reject(fn () => DB::table('entry_lines')->insert([
            'entry_id' => $second['id'], 'user_id' => $this->owner->id,
            'account_id' => $this->accounts['5141'], 'debit_centimes' => 1,
            'credit_centimes' => 0, 'ordre' => 1,
        ]), 'lines_entry_order_unique');
        $reject(fn () => DB::table('users')->where('id', $this->owner->id)->delete(), 'foreign key');

        $other = User::factory()->create();
        InitialLedger::seed($other);
        $otherJournal = Journal::where('user_id', $other->id)->where('code_journal', 'OD')->value('id');
        DB::table('entries')->insert([
            'user_id' => $other->id, 'journal_id' => $otherJournal,
            'date_ecriture' => '2026-12-01', 'libelle_ecriture' => 'Foreign original',
        ]);
        $otherEntry = (string) DB::table('entries')->where('user_id', $other->id)->value('id');
        $reject(fn () => DB::table('entries')->where('id', $second['id'])
            ->update(['contrepassation_de_id' => $otherEntry]), 'entries_reversal_owner_fk');

        $third = $this->create();
        DB::table('entries')->where('id', $second['id'])->update(['contrepassation_de_id' => $first['id']]);
        $reject(fn () => DB::table('entries')->where('id', $third['id'])
            ->update(['contrepassation_de_id' => $first['id']]), 'entries_reversal_unique');
    }

    public function test_sqlite_migration_has_lifecycle_columns_indexes_and_no_foreign_key_errors(): void
    {
        if (DB::getDriverName() !== 'sqlite') {
            $this->markTestSkipped('SQLite schema inspection is run with the in-memory driver.');
        }
        $columns = collect(DB::select('PRAGMA table_info(entries)'))->pluck('name')->all();
        foreach (['reference_piece', 'date_piece', 'numero_ecriture', 'validated_at',
            'created_at', 'updated_at', 'contrepassation_de_id'] as $name) {
            $this->assertContains($name, $columns);
        }
        $this->assertNotContains('reference', $columns);
        $entryIndexes = collect(DB::select('PRAGMA index_list(entries)'))->pluck('name')->all();
        $lineIndexes = collect(DB::select('PRAGMA index_list(entry_lines)'))->pluck('name')->all();
        $this->assertContains('entries_journal_number_unique', $entryIndexes);
        $this->assertContains('entries_reversal_unique', $entryIndexes);
        $this->assertContains('lines_entry_order_unique', $lineIndexes);
        $this->assertSame([], DB::select('PRAGMA foreign_key_check'));
    }
}
