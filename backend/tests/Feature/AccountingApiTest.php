<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Journal;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AccountingApiTest extends TestCase
{
    use RefreshDatabase;

    private function register(string $email): array
    {
        $response = $this->withHeaders(['Origin' => 'http://localhost:5173', 'Referer' => 'http://localhost:5173/'])
            ->postJson('/api/register', [
                'name' => 'Étudiant Test', 'email' => $email,
                'password' => 'student-test-password-2026',
                'password_confirmation' => 'student-test-password-2026',
            ]);
        $response->assertCreated();
        return $response->json();
    }

    public function test_register_seeds_only_the_new_users_ledger_and_entries_validate(): void
    {
        $first = $this->register('first@example.ma');
        $accounts = $this->getJson('/api/comptes')->assertOk()->json();
        $journals = $this->getJson('/api/journaux')->assertOk()->json();
        $this->assertCount(10, $accounts);
        $this->assertCount(5, $journals);
        $this->assertSame([], $this->getJson('/api/ecritures')->assertOk()->json());
        $ids = collect($accounts)->pluck('id', 'numeroCompte');
        $bank = $journals[0]['id'];
        $entry = [
            'dateEcriture' => '2026-11-30', 'referencePiece' => 'BQ-TEST-001',
            'libelleEcriture' => 'Encaissement client', 'journalId' => $bank,
            'lignes' => [
                ['compteId' => $ids['5141'], 'debitCentimes' => 120000, 'creditCentimes' => 0],
                ['compteId' => $ids['3421'], 'debitCentimes' => 0, 'creditCentimes' => 120000],
            ],
        ];
        $saved = $this->postJson('/api/ecritures', $entry)->assertCreated()->json();
        $this->assertSame((string) $first['id'], $saved['utilisateurId']);
        $this->assertSame(120000, $saved['lignes'][0]['debitCentimes']);
        $this->assertCount(1, $this->getJson('/api/ecritures')->assertOk()->json());
        $this->postJson('/api/ecritures', [...$entry, 'referencePiece' => 'BQ-BAD', 'lignes' => [
            ['compteId' => $ids['5141'], 'debitCentimes' => 100, 'creditCentimes' => 0],
            ['compteId' => $ids['3421'], 'debitCentimes' => 0, 'creditCentimes' => 99],
        ]])->assertUnprocessable()->assertJsonValidationErrors('equilibre');
        $this->deleteJson('/api/comptes/'.$ids['5141'])->assertStatus(409);

        $this->postJson('/api/logout')->assertNoContent();
        $second = $this->register('second@example.ma');
        $this->assertNotSame($first['id'], $second['id']);
        Sanctum::actingAs(User::findOrFail($second['id']));
        $this->assertSame([], $this->getJson('/api/ecritures')->assertOk()->json());
        $this->getJson('/api/ecritures/'.$saved['id'])->assertNotFound();
        $this->putJson('/api/ecritures/'.$saved['id'], $entry)->assertNotFound();
        $this->deleteJson('/api/ecritures/'.$saved['id'])->assertNotFound();
        $this->getJson('/api/comptes')->assertOk()->assertJsonCount(10);
    }

    public function test_vat_snapshot_recalculates_signed_reversals_and_stays_frozen(): void
    {
        $this->register('vat@example.ma');
        $accounts = collect($this->getJson('/api/comptes')->json())->pluck('id', 'numeroCompte');
        $journal = collect($this->getJson('/api/journaux')->json())->firstWhere('codeJournal', 'OD')['id'];
        $entry = [
            'dateEcriture' => '2026-11-15', 'datePiece' => '2026-11-15', 'referencePiece' => 'OD-REV-001',
            'libelleEcriture' => 'Extourne TVA', 'journalId' => $journal,
            'lignes' => [
                ['compteId' => $accounts['4455'], 'debitCentimes' => 500, 'creditCentimes' => 0],
                ['compteId' => $accounts['3455'], 'debitCentimes' => 0, 'creditCentimes' => 200],
                ['compteId' => $accounts['5141'], 'debitCentimes' => 0, 'creditCentimes' => 300],
            ],
        ];
        $savedEntry = $this->postJson('/api/ecritures', $entry)->assertCreated()->json();
        $this->withHeaders(['If-Match' => '"'.$savedEntry['revision'].'"'])
            ->postJson('/api/ecritures/'.$savedEntry['id'].'/valider')->assertOk();
        $period = ['periodeDebut' => '2026-11-01', 'periodeFin' => '2026-11-30'];
        $snapshot = $this->postJson('/api/declarations-tva', [...$period,
            'tvaFactureeAttendueCentimes' => -500,
            'tvaRecuperableAttendueCentimes' => -200,
        ])->assertCreated()->json();
        $this->assertSame(-500, $snapshot['tvaCollecteeCentimes']);
        $this->assertSame(-200, $snapshot['tvaDeductibleCentimes']);
        $this->assertSame(-300, $snapshot['montantNetCentimes']);
        $this->assertStringContainsString('T', $snapshot['dateGeneration']);
        $reversal = $this->postJson('/api/ecritures/'.$savedEntry['id'].'/contrepasser', [
            'dateEcriture' => '2026-11-20', 'datePiece' => '2026-11-20',
            'libelleEcriture' => 'Inverse TVA', 'referencePiece' => 'OD-REV-002',
        ])->assertCreated()->json();
        $this->withHeaders(['If-Match' => '"'.$reversal['revision'].'"'])
            ->postJson('/api/ecritures/'.$reversal['id'].'/valider')->assertOk();
        $updated = $this->postJson('/api/declarations-tva', [...$period,
            'tvaFactureeAttendueCentimes' => 0,
            'tvaRecuperableAttendueCentimes' => 0,
        ])->assertCreated()->json();
        $this->assertSame(0, $updated['montantNetCentimes']);
        $history = $this->getJson('/api/declarations-tva')->assertOk()->json();
        $this->assertCount(2, $history);
        $this->assertContains($snapshot, $history);
        $this->assertContains($updated, $history);
    }

    public function test_account_crud_and_entry_update_replace_lines_atomically(): void
    {
        $this->register('crud@example.ma');
        $accounts = collect($this->getJson('/api/comptes')->json())->pluck('id', 'numeroCompte');
        $journal = collect($this->getJson('/api/journaux')->json())->firstWhere('codeJournal', 'OD')['id'];
        $created = $this->postJson('/api/comptes', [
            'numeroCompte' => '8999', 'libelleCompte' => 'Compte libre',
        ])->assertCreated()->json();
        $this->putJson('/api/comptes/'.$created['id'], [
            'numeroCompte' => '8999', 'libelleCompte' => 'Compte corrigé',
        ])->assertOk()->assertJsonPath('libelleCompte', 'Compte corrigé');
        $this->deleteJson('/api/comptes/'.$created['id'])->assertNoContent();

        $entry = [
            'dateEcriture' => '2026-11-30', 'referencePiece' => 'OD-UPDATE', 'libelleEcriture' => 'Mouvement', 'journalId' => $journal,
            'lignes' => [
                ['compteId' => $accounts['5141'], 'debitCentimes' => 1000, 'creditCentimes' => 0],
                ['compteId' => $accounts['3421'], 'debitCentimes' => 0, 'creditCentimes' => 1000],
            ],
        ];
        $saved = $this->postJson('/api/ecritures', $entry)->assertCreated()->json();
        $updated = $this->withHeaders(['If-Match' => '"'.$saved['revision'].'"'])->putJson('/api/ecritures/'.$saved['id'], [
            ...$entry,
            'lignes' => [
                ['compteId' => $accounts['5141'], 'debitCentimes' => 2500, 'creditCentimes' => 0],
                ['compteId' => $accounts['3421'], 'debitCentimes' => 0, 'creditCentimes' => 2500],
            ],
        ])->assertOk()->json();
        $this->assertSame(2500, $updated['lignes'][0]['debitCentimes']);
        $this->assertNotSame($saved['lignes'][0]['id'], $updated['lignes'][0]['id']);
        $this->assertCount(2, $updated['lignes']);
        $this->withHeaders(['If-Match' => '"'.$updated['revision'].'"'])->putJson('/api/ecritures/'.$saved['id'], [
            ...$entry, 'lignes' => [
                ['compteId' => $accounts['5141'], 'debitCentimes' => 2500, 'creditCentimes' => 0],
                ['compteId' => $accounts['3421'], 'debitCentimes' => 0, 'creditCentimes' => 2400],
            ],
        ])->assertUnprocessable();
        $this->getJson('/api/ecritures/'.$saved['id'])->assertOk()->assertJsonPath('lignes.0.debitCentimes', 2500);
    }

    public function test_existing_account_choices_survive_migration_and_seeding(): void
    {
        $user = $this->register('seed@example.ma');
        $cash = Account::where('user_id', $user['id'])->where('numero_compte', '5161')->firstOrFail();
        $supplier = Account::where('user_id', $user['id'])->where('numero_compte', '4411')->firstOrFail();

        $this->deleteJson('/api/comptes/'.$cash->id)->assertNoContent();
        $this->putJson('/api/comptes/'.$supplier->id, [
            'numeroCompte' => '4499', 'libelleCompte' => 'Fournisseurs',
        ])->assertOk()->assertJsonPath('id', (string) $supplier->id);

        $this->artisan('migrate', ['--force' => true])->assertSuccessful();
        $this->artisan('db:seed')->assertSuccessful();
        $this->assertSame(9, Account::where('user_id', $user['id'])->count());
        $this->assertDatabaseMissing('accounts', ['user_id' => $user['id'], 'numero_compte' => '5161']);
        $this->assertDatabaseMissing('accounts', ['user_id' => $user['id'], 'numero_compte' => '4411']);
        $this->assertDatabaseHas('accounts', [
            'id' => $supplier->id, 'user_id' => $user['id'], 'numero_compte' => '4499',
        ]);
        $this->assertSame(5, Journal::where('user_id', $user['id'])->count());
    }

    public function test_entry_lines_must_be_a_list_with_valid_order(): void
    {
        $this->register('lines@example.ma');
        $accounts = collect($this->getJson('/api/comptes')->json())->pluck('id', 'numeroCompte');
        $journal = collect($this->getJson('/api/journaux')->json())->firstWhere('codeJournal', 'OD')['id'];
        $entry = [
            'dateEcriture' => '2026-11-30',
            'referencePiece' => 'OD-LINES',
            'libelleEcriture' => 'Contrôle des lignes',
            'journalId' => $journal,
            'lignes' => [
                ['compteId' => $accounts['5141'], 'debitCentimes' => 100, 'creditCentimes' => 0],
                ['compteId' => $accounts['3421'], 'debitCentimes' => 0, 'creditCentimes' => 100],
            ],
        ];

        $this->postJson('/api/ecritures', [...$entry, 'lignes' => ['bad', 'lines']])
            ->assertUnprocessable()->assertJsonValidationErrors('lignes.0');
        $this->postJson('/api/ecritures', [...$entry, 'lignes' => [1 => $entry['lignes'][0], 2 => $entry['lignes'][1]]])
            ->assertUnprocessable()->assertJsonValidationErrors('lignes');
        $this->postJson('/api/ecritures', [
            ...$entry,
            'lignes' => [$entry['lignes'][0], [...$entry['lignes'][1], 'ordre' => 1]],
        ])->assertUnprocessable()->assertJsonValidationErrors('lignes.1');

        $this->postJson('/api/ecritures', $entry)->assertCreated()
            ->assertJsonPath('lignes.1.ordre', 2);
    }

    public function test_database_rejects_cross_user_journals_and_accounts(): void
    {
        $first = $this->register('owner@example.ma');
        $firstAccounts = collect($this->getJson('/api/comptes')->json())->pluck('id', 'numeroCompte');
        $firstJournal = collect($this->getJson('/api/journaux')->json())->firstWhere('codeJournal', 'VE')['id'];

        $this->postJson('/api/logout')->assertNoContent();
        $second = $this->register('other@example.ma');
        $otherAccount = Account::where('user_id', $second['id'])->where('numero_compte', '3421')->firstOrFail()->id;
        $otherJournal = Journal::where('user_id', $second['id'])->where('code_journal', 'VE')->firstOrFail()->id;

        $this->assertForeignKeyRejects(fn () => DB::table('entries')->insert([
            'user_id' => $first['id'], 'journal_id' => $otherJournal,
            'date_ecriture' => '2026-11-30', 'reference_piece' => 'VE-WRONG-OWNER',
            'libelle_ecriture' => 'Journal étranger',
        ]));

        Sanctum::actingAs(User::findOrFail($first['id']));
        $saved = $this->postJson('/api/ecritures', [
            'dateEcriture' => '2026-11-30', 'referencePiece' => 'VE-OWNER-001',
            'libelleEcriture' => 'Vente test', 'journalId' => $firstJournal,
            'lignes' => [
                ['compteId' => $firstAccounts['3421'], 'debitCentimes' => 120000, 'creditCentimes' => 0],
                ['compteId' => $firstAccounts['7111'], 'debitCentimes' => 0, 'creditCentimes' => 120000],
            ],
        ])->assertCreated()->json();
        $this->assertSame(
            [$first['id'], $first['id']],
            DB::table('entry_lines')->where('entry_id', $saved['id'])->orderBy('ordre')->pluck('user_id')
                ->map(fn ($userId) => (string) $userId)->all(),
        );

        $this->assertForeignKeyRejects(fn () => DB::table('entry_lines')->insert([
            'user_id' => $first['id'], 'entry_id' => $saved['id'], 'account_id' => $otherAccount,
            'debit_centimes' => 100, 'credit_centimes' => 0, 'ordre' => 3,
        ]));
        $this->assertForeignKeyRejects(fn () => DB::table('entry_lines')->insert([
            'user_id' => $second['id'], 'entry_id' => $saved['id'], 'account_id' => $otherAccount,
            'debit_centimes' => 100, 'credit_centimes' => 0, 'ordre' => 3,
        ]));
        $this->assertSame(2, DB::table('entry_lines')->where('entry_id', $saved['id'])->count());
    }

    public function test_mysql_rejects_invalid_dates_and_line_amounts(): void
    {
        if (DB::getDriverName() !== 'mysql') {
            $this->markTestSkipped('MySQL CHECK constraints are verified on the production database engine.');
        }

        $user = $this->register('checks@example.ma');
        $accounts = collect($this->getJson('/api/comptes')->json())->pluck('id', 'numeroCompte');
        $journal = collect($this->getJson('/api/journaux')->json())->firstWhere('codeJournal', 'VE')['id'];
        foreach (['1899-12-31', '2100-01-01'] as $date) {
            $this->assertCheckRejects('entries_date_range_chk', fn () => DB::table('entries')->insert([
                'user_id' => $user['id'], 'journal_id' => $journal,
                'date_ecriture' => $date, 'reference_piece' => 'VE-'.$date,
                'libelle_ecriture' => 'Date hors plage',
            ]));
        }

        $saved = $this->postJson('/api/ecritures', [
            'dateEcriture' => '2026-11-30', 'referencePiece' => 'VE-CHECK-001',
            'libelleEcriture' => 'Vente test', 'journalId' => $journal,
            'lignes' => [
                ['compteId' => $accounts['3421'], 'debitCentimes' => 120000, 'creditCentimes' => 0],
                ['compteId' => $accounts['7111'], 'debitCentimes' => 0, 'creditCentimes' => 120000],
            ],
        ])->assertCreated()->json();

        foreach ([
            [-1, 0, 3],
            [100, 100, 3],
            [0, 0, 3],
            [9007199254740992, 0, 3],
            [100, 0, 0],
        ] as [$debit, $credit, $order]) {
            $this->assertCheckRejects('lines_amounts_chk', fn () => DB::table('entry_lines')->insert([
                'user_id' => $user['id'], 'entry_id' => $saved['id'],
                'account_id' => $accounts['3421'], 'debit_centimes' => $debit,
                'credit_centimes' => $credit, 'ordre' => $order,
            ]));
        }
        $this->assertSame(2, DB::table('entry_lines')->where('entry_id', $saved['id'])->count());
    }

    private function assertForeignKeyRejects(callable $write): void
    {
        try {
            $write();
        } catch (QueryException $exception) {
            $this->assertStringContainsString('foreign key', strtolower($exception->getMessage()));
            return;
        }

        $this->fail('The database accepted a cross-user accounting link.');
    }

    private function assertCheckRejects(string $name, callable $write): void
    {
        try {
            $write();
        } catch (QueryException $exception) {
            $this->assertStringContainsString($name, $exception->getMessage());
            return;
        }

        $this->fail('The database accepted a row violating '.$name.'.');
    }
}
