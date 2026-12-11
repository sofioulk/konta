<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Journal;
use App\Models\User;
use App\Support\InitialLedger;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AccountRulesTest extends TestCase
{
    use RefreshDatabase;

    private function owner(): User
    {
        $owner = User::factory()->create();
        InitialLedger::seed($owner);
        Sanctum::actingAs($owner);
        return $owner;
    }

    private function account(User $owner, string $number): Account
    {
        return Account::where('user_id', $owner->id)->where('numero_compte', $number)->firstOrFail();
    }

    private function draft(User $owner, string $number = '5141'): array
    {
        $journal = Journal::where('user_id', $owner->id)->where('code_journal', 'OD')->firstOrFail();
        return $this->postJson('/api/ecritures', [
            'journalId' => (string) $journal->id,
            'dateEcriture' => '2026-12-01',
            'referencePiece' => 'OD-V2-001',
            'datePiece' => '2026-12-01',
            'libelleEcriture' => 'Synthetic account usage',
            'lignes' => [
                ['compteId' => (string) $this->account($owner, $number)->id, 'debitCentimes' => 100, 'creditCentimes' => 0],
                ['compteId' => (string) $this->account($owner, '3421')->id, 'debitCentimes' => 0, 'creditCentimes' => 100],
            ],
        ])->assertCreated()->json();
    }

    public function test_all_eight_account_families_derive_their_types_and_return_string_ids(): void
    {
        $owner = $this->owner();
        foreach ([
            ['1999', 'Financement permanent'],
            ['2999', 'Actif'],
            ['3999', 'Actif'],
            ['4999', 'Passif'],
            ['5999', 'Trésorerie'],
            ['6999', 'Charges'],
            ['7999', 'Produits'],
            ['8999', 'Résultats'],
        ] as [$number, $type]) {
            $created = $this->postJson('/api/comptes', [
                'numeroCompte' => $number,
                'libelleCompte' => '  Synthétique  ',
            ])->assertCreated()->json();
            $this->assertSame(['id', 'numeroCompte', 'libelleCompte', 'typeCompte'], array_keys($created));
            $this->assertIsString($created['id']);
            $this->assertSame($number, $created['numeroCompte']);
            $this->assertSame('Synthétique', $created['libelleCompte']);
            $this->assertSame($type, $created['typeCompte']);
            $this->assertDatabaseHas('accounts', [
                'id' => $created['id'], 'user_id' => $owner->id,
                'numero_compte' => $number, 'type_compte' => $type,
            ]);
        }
        $this->assertCount(18, $this->getJson('/api/comptes')->assertOk()->json());
    }

    public function test_invalid_fields_duplicate_code_and_client_owned_fields_are_rejected(): void
    {
        $owner = $this->owner();
        foreach (['0999', '9999', '123', '12345678901', '12A4'] as $number) {
            $this->postJson('/api/comptes', [
                'numeroCompte' => $number, 'libelleCompte' => 'Bad',
            ])->assertUnprocessable()->assertJsonValidationErrors('numeroCompte');
        }
        $this->postJson('/api/comptes', [
            'numeroCompte' => 2999, 'libelleCompte' => 'Number',
        ])->assertUnprocessable()->assertJsonValidationErrors('numeroCompte');
        foreach (['   ', str_repeat('x', 256)] as $label) {
            $this->postJson('/api/comptes', [
                'numeroCompte' => '2999', 'libelleCompte' => $label,
            ])->assertUnprocessable()->assertJsonValidationErrors('libelleCompte');
        }
        foreach ([
            ['typeCompte' => 'Passif'], ['type_compte' => 'Passif'],
            ['user_id' => $owner->id + 1], ['utilisateurId' => (string) ($owner->id + 1)],
        ] as $injection) {
            $this->postJson('/api/comptes', [
                'numeroCompte' => '2999', 'libelleCompte' => 'Safe', ...$injection,
            ])->assertUnprocessable();
        }
        $created = $this->postJson('/api/comptes', [
            'numeroCompte' => '2999', 'libelleCompte' => 'Safe',
        ])->assertCreated()->assertJsonPath('typeCompte', 'Actif')->json();
        $this->postJson('/api/comptes', [
            'numeroCompte' => '2999', 'libelleCompte' => 'Duplicate',
        ])->assertUnprocessable()->assertJsonValidationErrors('numeroCompte');
        $this->putJson('/api/comptes/'.$created['id'], [
            'numeroCompte' => '2999', 'libelleCompte' => 'Changed', 'typeCompte' => 'Passif',
        ])->assertUnprocessable()->assertJsonValidationErrors('typeCompte')
            ->assertJsonPath('errors.typeCompte.0', 'Le champ type de compte ne doit pas être présent.');
        $this->putJson('/api/comptes/'.$created['id'], [
            'numeroCompte' => '9999', 'libelleCompte' => 'Changed',
        ])->assertUnprocessable()->assertJsonValidationErrors('numeroCompte');
        $this->putJson('/api/comptes/'.$created['id'], [
            'numeroCompte' => '3421', 'libelleCompte' => 'Duplicate',
        ])->assertUnprocessable()->assertJsonValidationErrors('numeroCompte');
        $this->assertDatabaseHas('accounts', ['id' => $created['id'], 'numero_compte' => '2999', 'type_compte' => 'Actif']);
        $this->assertSame(1, Account::where('user_id', $owner->id)->where('numero_compte', '2999')->count());

        $other = $this->owner();
        $this->postJson('/api/comptes', [
            'numeroCompte' => '2999', 'libelleCompte' => 'Other workspace',
        ])->assertCreated()->assertJsonPath('typeCompte', 'Actif');
        $this->assertSame(1, Account::where('user_id', $other->id)->where('numero_compte', '2999')->count());
    }

    public function test_unused_accounts_can_be_renumbered_reclassified_and_deleted(): void
    {
        $this->owner();
        $created = $this->postJson('/api/comptes', [
            'numeroCompte' => '2999', 'libelleCompte' => 'Before',
        ])->assertCreated()->json();
        $this->putJson('/api/comptes/'.$created['id'], [
            'numeroCompte' => '6999', 'libelleCompte' => '  After  ',
        ])->assertOk()->assertExactJson([
            'id' => $created['id'], 'numeroCompte' => '6999',
            'libelleCompte' => 'After', 'typeCompte' => 'Charges',
        ]);
        $this->assertDatabaseHas('accounts', ['id' => $created['id'], 'numero_compte' => '6999', 'type_compte' => 'Charges']);
        $this->deleteJson('/api/comptes/'.$created['id'])->assertNoContent();
        $this->assertDatabaseMissing('accounts', ['id' => $created['id']]);
    }

    public function test_account_route_ids_must_be_canonical_and_cannot_mutate_an_alias(): void
    {
        $owner = $this->owner();
        $account = $this->account($owner, '5141');
        foreach (['0'.$account->id, $account->id.'e0', '0', 'abc', '999999999999999999999999'] as $routeId) {
            $this->putJson('/api/comptes/'.$routeId, [
                'numeroCompte' => '5141', 'libelleCompte' => 'Altered',
            ])->assertNotFound();
            $this->deleteJson('/api/comptes/'.$routeId)->assertNotFound();
        }
        $this->assertSame('Banque', $account->fresh()->libelle_compte);
        $this->assertSame(10, DB::table('accounts')->where('user_id', $owner->id)->count());
    }

    public function test_protected_roots_keep_their_numbers_and_cannot_be_deleted(): void
    {
        $owner = $this->owner();
        foreach (['3455', '4455'] as $number) {
            $account = $this->account($owner, $number);
            $this->putJson('/api/comptes/'.$account->id, [
                'numeroCompte' => $number === '3455' ? '3456' : '4456',
                'libelleCompte' => 'Changed',
            ])->assertStatus(409);
            $this->deleteJson('/api/comptes/'.$account->id)->assertStatus(409);
            $this->putJson('/api/comptes/'.$account->id, [
                'numeroCompte' => $number, 'libelleCompte' => 'Corrected label',
            ])->assertOk()->assertJsonPath('libelleCompte', 'Corrected label');
            $this->assertDatabaseHas('accounts', ['id' => $account->id, 'numero_compte' => $number]);
        }
    }

    public function test_draft_usage_allows_label_correction_but_blocks_number_and_delete(): void
    {
        $owner = $this->owner();
        $draft = $this->draft($owner);
        $bank = $this->account($owner, '5141');
        $before = DB::table('entry_lines')->where('entry_id', $draft['id'])->orderBy('ordre')->get()->toArray();
        $this->putJson('/api/comptes/'.$bank->id, [
            'numeroCompte' => '5142', 'libelleCompte' => 'Bank',
        ])->assertStatus(409);
        $this->deleteJson('/api/comptes/'.$bank->id)->assertStatus(409);
        $this->putJson('/api/comptes/'.$bank->id, [
            'numeroCompte' => '5141', 'libelleCompte' => 'Corrected bank',
        ])->assertOk()->assertJsonPath('libelleCompte', 'Corrected bank');
        $this->assertEquals($before, DB::table('entry_lines')->where('entry_id', $draft['id'])->orderBy('ordre')->get()->toArray());
        $this->assertSame('5141', $bank->fresh()->numero_compte);
    }

    public function test_validated_usage_freezes_number_label_and_delete_without_changing_history(): void
    {
        $owner = $this->owner();
        $draft = $this->draft($owner);
        DB::table('entries')->where('id', $draft['id'])->update([
            'numero_ecriture' => 1, 'validated_at' => '2026-12-01 12:00:00',
        ]);
        $bank = $this->account($owner, '5141');
        $before = DB::table('entries')->where('id', $draft['id'])->first();
        $lines = DB::table('entry_lines')->where('entry_id', $draft['id'])->orderBy('ordre')->get()->toArray();
        $this->putJson('/api/comptes/'.$bank->id, [
            'numeroCompte' => '5142', 'libelleCompte' => 'Bank',
        ])->assertStatus(409);
        $this->putJson('/api/comptes/'.$bank->id, [
            'numeroCompte' => '5141', 'libelleCompte' => 'New label',
        ])->assertStatus(409);
        $this->deleteJson('/api/comptes/'.$bank->id)->assertStatus(409);
        $this->assertSame('Banque', $bank->fresh()->libelle_compte);
        $this->assertSame('Trésorerie', $bank->fresh()->type_compte);
        $this->assertEquals($before, DB::table('entries')->where('id', $draft['id'])->first());
        $this->assertEquals($lines, DB::table('entry_lines')->where('entry_id', $draft['id'])->orderBy('ordre')->get()->toArray());
    }

    public function test_foreign_account_is_hidden_and_fixed_journals_have_only_a_read_route(): void
    {
        $owner = $this->owner();
        $foreignAccount = $this->account($owner, '5141');
        $journals = $this->getJson('/api/journaux')->assertOk()->json();
        $this->assertCount(5, $journals);
        $this->assertSame(['AC', 'BQ', 'CA', 'OD', 'VE'], array_column($journals, 'codeJournal'));
        $this->assertSame([
            'AC' => 'Achats', 'BQ' => 'Banque', 'CA' => 'Caisse',
            'OD' => 'Opérations diverses', 'VE' => 'Ventes',
        ], array_column($journals, 'libelleJournal', 'codeJournal'));
        foreach ($journals as $journal) {
            $this->assertSame(['id', 'codeJournal', 'libelleJournal', 'typeJournal'], array_keys($journal));
            $this->assertIsString($journal['id']);
            $this->assertSame($owner->id, Journal::findOrFail($journal['id'])->user_id);
        }
        $journalRoutes = collect(Route::getRoutes()->getRoutes())
            ->filter(fn ($route) => str_starts_with($route->uri(), 'api/journaux'));
        $this->assertCount(1, $journalRoutes);
        $this->assertSame('api/journaux', $journalRoutes->first()->uri());
        $this->assertSame(['GET', 'HEAD'], $journalRoutes->first()->methods());
        $this->assertSame(5, Journal::where('user_id', $owner->id)->count());

        $other = $this->owner();
        $this->putJson('/api/comptes/'.$foreignAccount->id, [
            'numeroCompte' => '5141', 'libelleCompte' => 'Foreign',
        ])->assertNotFound();
        $this->deleteJson('/api/comptes/'.$foreignAccount->id)->assertNotFound();
        $this->assertSame('Banque', $foreignAccount->fresh()->libelle_compte);
        $this->assertCount(5, $this->getJson('/api/journaux')->assertOk()->json());
        $this->assertSame(5, Journal::where('user_id', $other->id)->count());
    }

    public function test_unchanged_update_cannot_hide_an_inconsistent_stored_classification(): void
    {
        $owner = $this->owner();
        $bank = $this->account($owner, '5141');
        $payload = ['numeroCompte' => '5141', 'libelleCompte' => 'Banque'];

        // A no-op remains valid, including when the account has validated usage.
        $this->putJson('/api/comptes/'.$bank->id, $payload)->assertOk();
        $draft = $this->draft($owner);
        $this->withHeaders(['If-Match' => '"'.$draft['revision'].'"'])
            ->postJson('/api/ecritures/'.$draft['id'].'/valider')->assertOk();
        $this->putJson('/api/comptes/'.$bank->id, $payload)->assertOk();

        foreach ([$bank, $this->account($owner, '5161')] as $account) {
            DB::table('accounts')->where('id', $account->id)->update(['type_compte' => 'Passif']);
            $before = DB::table('accounts')->where('id', $account->id)->first();
            $this->putJson('/api/comptes/'.$account->id, [
                'numeroCompte' => $account->numero_compte, 'libelleCompte' => $account->libelle_compte,
            ])->assertUnprocessable()->assertJsonValidationErrors('comptes');
            $this->assertEquals($before, DB::table('accounts')->where('id', $account->id)->first());
        }
    }

    public function test_unknown_account_fields_are_rejected_without_writes(): void
    {
        $owner = $this->owner();
        $payload = ['numeroCompte' => '2999', 'libelleCompte' => 'Synthetic', 'unexpected' => null];
        $this->postJson('/api/comptes', $payload)->assertUnprocessable()
            ->assertJsonValidationErrors('unexpected');
        $this->assertSame(10, Account::where('user_id', $owner->id)->count());
        $bank = $this->account($owner, '5141');
        $before = $bank->getAttributes();
        $this->putJson('/api/comptes/'.$bank->id, $payload)->assertUnprocessable()
            ->assertJsonValidationErrors('unexpected');
        $this->assertSame($before, $bank->fresh()->getAttributes());
    }
}
