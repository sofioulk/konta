<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Journal;
use App\Models\User;
use App\Support\InitialLedger;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\Support\IndependentWorker;
use Tests\TestCase;

class EntryConcurrencyTest extends TestCase
{
    // These tests deliberately use committed synthetic fixtures, not RefreshDatabase.
    public function test_account_mutation_waits_for_a_committed_entry_transaction(): void
    {
        if (DB::getDriverName() !== 'mysql') {
            $this->markTestSkipped('Two independent MySQL connections are required.');
        }
        $owner = User::factory()->create();
        InitialLedger::seed($owner);
        $bank = Account::where('user_id', $owner->id)->where('numero_compte', '5141')->firstOrFail();
        $client = Account::where('user_id', $owner->id)->where('numero_compte', '3421')->firstOrFail();
        $journal = Journal::where('user_id', $owner->id)->where('code_journal', 'OD')->firstOrFail();
        $marker = storage_path('app/v2-entry-worker-'.$owner->id.'.flag');
        $worker = null;
        try {
            $connectionA = DB::selectOne('SELECT CONNECTION_ID() AS id')->id;
            DB::beginTransaction();
            User::whereKey($owner->id)->lockForUpdate()->firstOrFail();
            $entryId = DB::table('entries')->insertGetId([
                'user_id' => $owner->id, 'journal_id' => $journal->id,
                'date_ecriture' => '2026-12-01', 'libelle_ecriture' => 'Committed concurrent fixture',
            ]);
            DB::table('entry_lines')->insert([
                ['entry_id' => $entryId, 'user_id' => $owner->id, 'account_id' => $bank->id,
                    'debit_centimes' => 100, 'credit_centimes' => 0, 'ordre' => 1],
                ['entry_id' => $entryId, 'user_id' => $owner->id, 'account_id' => $client->id,
                    'debit_centimes' => 0, 'credit_centimes' => 100, 'ordre' => 2],
            ]);

            $environment = array_merge(getenv(), [
                'V2_ENTRY_WORKER_OWNER_ID' => (string) $owner->id,
                'V2_ENTRY_WORKER_ACCOUNT_ID' => (string) $bank->id,
                'V2_ENTRY_WORKER_MARKER' => $marker,
                'APP_ENV' => 'testing',
            ]);
            $worker = IndependentWorker::start(['php', 'vendor/bin/phpunit', '--filter', 'test_worker_account_update', '--no-progress'], $environment, base_path());
            $deadline = microtime(true) + 20;
            while (! file_exists($marker) && microtime(true) < $deadline) {
                usleep(100000);
            }
            $this->assertFileExists($marker);
            $connectionB = trim(file_get_contents($marker));
            $this->assertNotSame((string) $connectionA, $connectionB);
            usleep(700000);
            $this->assertTrue($worker->running(), 'Account update did not wait for the owner lock.');
            $this->assertSame('Banque', DB::table('accounts')->where('id', $bank->id)->value('libelle_compte'));
            DB::commit();

            [$exit, $output] = $worker->wait(20);
            $this->assertSame(0, $exit, $output);
            $this->assertSame('Banque updated after entry commit', DB::table('accounts')->where('id', $bank->id)->value('libelle_compte'));
            $this->assertSame(2, DB::table('entry_lines')->where('entry_id', $entryId)->count());
        } finally {
            if (DB::transactionLevel() > 0) {
                DB::rollBack();
            }
            $worker?->stop();
            @unlink($marker);
            DB::table('entry_lines')->where('user_id', $owner->id)->delete();
            DB::table('entries')->where('user_id', $owner->id)->delete();
            DB::table('accounts')->where('user_id', $owner->id)->delete();
            DB::table('journals')->where('user_id', $owner->id)->delete();
            DB::table('users')->where('id', $owner->id)->delete();
        }
    }

    public function test_worker_account_update(): void
    {
        $ownerId = getenv('V2_ENTRY_WORKER_OWNER_ID');
        if (! $ownerId) {
            $this->markTestSkipped('Only the parent concurrency test launches this worker.');
        }
        Sanctum::actingAs(User::findOrFail($ownerId));
        $connection = DB::selectOne('SELECT CONNECTION_ID() AS id')->id;
        IndependentWorker::markUserLockAttempt(getenv('V2_ENTRY_WORKER_MARKER'), (string) $connection);
        if (getenv('V2_ENTRY_WORKER_ACTION') === 'renumber') {
            $this->putJson('/api/comptes/'.getenv('V2_ENTRY_WORKER_ACCOUNT_ID'), [
                'numeroCompte' => '5142',
                'libelleCompte' => 'Changed after draft commit',
            ])->assertStatus(409);
            return;
        }
        $this->putJson('/api/comptes/'.getenv('V2_ENTRY_WORKER_ACCOUNT_ID'), [
            'numeroCompte' => '5141',
            'libelleCompte' => 'Banque updated after entry commit',
        ])->assertOk();
    }

    public function test_renumber_waits_for_draft_creation_then_returns_conflict(): void
    {
        if (DB::getDriverName() !== 'mysql') {
            $this->markTestSkipped('Two independent MySQL connections are required.');
        }
        $owner = User::factory()->create();
        InitialLedger::seed($owner);
        $bank = Account::where('user_id', $owner->id)->where('numero_compte', '5141')->firstOrFail();
        $client = Account::where('user_id', $owner->id)->where('numero_compte', '3421')->firstOrFail();
        $journal = Journal::where('user_id', $owner->id)->where('code_journal', 'OD')->firstOrFail();
        $marker = storage_path('app/v2-account-renumber-'.$owner->id.'.flag');
        $worker = null;
        try {
            DB::beginTransaction();
            User::whereKey($owner->id)->lockForUpdate()->firstOrFail();
            $entryId = DB::table('entries')->insertGetId([
                'user_id' => $owner->id, 'journal_id' => $journal->id,
                'date_ecriture' => '2026-12-01', 'libelle_ecriture' => 'Concurrent draft fixture',
            ]);
            DB::table('entry_lines')->insert([
                ['entry_id' => $entryId, 'user_id' => $owner->id, 'account_id' => $bank->id,
                    'debit_centimes' => 100, 'credit_centimes' => 0, 'ordre' => 1],
                ['entry_id' => $entryId, 'user_id' => $owner->id, 'account_id' => $client->id,
                    'debit_centimes' => 0, 'credit_centimes' => 100, 'ordre' => 2],
            ]);
            $environment = array_merge(getenv(), [
                'V2_ENTRY_WORKER_OWNER_ID' => (string) $owner->id,
                'V2_ENTRY_WORKER_ACCOUNT_ID' => (string) $bank->id,
                'V2_ENTRY_WORKER_MARKER' => $marker,
                'V2_ENTRY_WORKER_ACTION' => 'renumber',
                'APP_ENV' => 'testing',
            ]);
            $worker = IndependentWorker::start(['php', 'vendor/bin/phpunit', '--filter', 'test_worker_account_update', '--no-progress'], $environment, base_path());
            $deadline = microtime(true) + 20;
            while (! file_exists($marker) && microtime(true) < $deadline) {
                usleep(100000);
            }
            $this->assertFileExists($marker);
            usleep(700000);
            $this->assertTrue($worker->running(), 'Renumber did not wait for the owner lock.');
            DB::commit();

            [$exit, $output] = $worker->wait(20);
            $this->assertSame(0, $exit, $output);
            $this->assertSame('5141', DB::table('accounts')->where('id', $bank->id)->value('numero_compte'));
            $this->assertSame(2, DB::table('entry_lines')->where('entry_id', $entryId)->count());
        } finally {
            if (DB::transactionLevel() > 0) {
                DB::rollBack();
            }
            $worker?->stop();
            @unlink($marker);
            DB::table('entry_lines')->where('user_id', $owner->id)->delete();
            DB::table('entries')->where('user_id', $owner->id)->delete();
            DB::table('accounts')->where('user_id', $owner->id)->delete();
            DB::table('journals')->where('user_id', $owner->id)->delete();
            DB::table('users')->where('id', $owner->id)->delete();
        }
    }

    public function test_stale_revision_from_a_second_mysql_connection_cannot_overwrite_or_delete(): void
    {
        if (DB::getDriverName() !== 'mysql') {
            $this->markTestSkipped('Two independent MySQL connections are required.');
        }
        $owner = User::factory()->create();
        InitialLedger::seed($owner);
        Sanctum::actingAs($owner);
        $bank = (string) Account::where('user_id', $owner->id)->where('numero_compte', '5141')->value('id');
        $client = (string) Account::where('user_id', $owner->id)->where('numero_compte', '3421')->value('id');
        $journal = (string) Journal::where('user_id', $owner->id)->where('code_journal', 'OD')->value('id');
        $payload = [
            'journalId' => $journal, 'dateEcriture' => '2026-12-01',
            'libelleEcriture' => 'Before concurrent update',
            'lignes' => [
                ['compteId' => $bank, 'debitCentimes' => 100, 'creditCentimes' => 0],
                ['compteId' => $client, 'debitCentimes' => 0, 'creditCentimes' => 100],
            ],
        ];
        $entry = $this->postJson('/api/ecritures', $payload)->assertCreated()->json();
        $connectionA = DB::selectOne('SELECT CONNECTION_ID() AS id')->id;
        $marker = storage_path('app/v2-entry-revision-'.$owner->id.'.flag');
        $worker = null;
        try {
            $environment = array_merge(getenv(), [
                'V2_ENTRY_WORKER_OWNER_ID' => (string) $owner->id,
                'V2_ENTRY_WORKER_ENTRY_ID' => $entry['id'],
                'V2_ENTRY_WORKER_REVISION' => $entry['revision'],
                'V2_ENTRY_WORKER_MARKER' => $marker,
                'APP_ENV' => 'testing',
            ]);
            $worker = IndependentWorker::start(['php', 'vendor/bin/phpunit', '--filter', 'test_worker_entry_update', '--no-progress'], $environment, base_path());
            [$exit, $output] = $worker->wait(20);
            $this->assertSame(0, $exit, $output);
            $this->assertFileExists($marker);
            $this->assertNotSame((string) $connectionA, trim(file_get_contents($marker)));
            $current = $this->getJson('/api/ecritures/'.$entry['id'])->assertOk()->json();
            $this->assertNotSame($entry['revision'], $current['revision']);
            $this->assertSame('After concurrent update', $current['libelleEcriture']);
            $this->withHeaders(['If-Match' => '"'.$entry['revision'].'"'])
                ->putJson('/api/ecritures/'.$entry['id'], $payload)->assertStatus(412);
            $this->withHeaders(['If-Match' => '"'.$entry['revision'].'"'])
                ->deleteJson('/api/ecritures/'.$entry['id'])->assertStatus(412);
            $this->assertSame($current['revision'], $this->getJson('/api/ecritures/'.$entry['id'])->json('revision'));
        } finally {
            $worker?->stop();
            @unlink($marker);
            DB::table('entry_lines')->where('user_id', $owner->id)->delete();
            DB::table('entries')->where('user_id', $owner->id)->delete();
            DB::table('accounts')->where('user_id', $owner->id)->delete();
            DB::table('journals')->where('user_id', $owner->id)->delete();
            DB::table('users')->where('id', $owner->id)->delete();
        }
    }

    public function test_worker_entry_update(): void
    {
        $ownerId = getenv('V2_ENTRY_WORKER_OWNER_ID');
        if (! $ownerId || ! getenv('V2_ENTRY_WORKER_ENTRY_ID')) {
            $this->markTestSkipped('Only the parent concurrency test launches this worker.');
        }
        Sanctum::actingAs(User::findOrFail($ownerId));
        $connection = DB::selectOne('SELECT CONNECTION_ID() AS id')->id;
        file_put_contents(getenv('V2_ENTRY_WORKER_MARKER'), (string) $connection);
        $bank = (string) Account::where('user_id', $ownerId)->where('numero_compte', '5141')->value('id');
        $client = (string) Account::where('user_id', $ownerId)->where('numero_compte', '3421')->value('id');
        $journal = (string) Journal::where('user_id', $ownerId)->where('code_journal', 'OD')->value('id');
        $this->withHeaders(['If-Match' => '"'.getenv('V2_ENTRY_WORKER_REVISION').'"'])
            ->putJson('/api/ecritures/'.getenv('V2_ENTRY_WORKER_ENTRY_ID'), [
                'journalId' => $journal, 'dateEcriture' => '2026-12-01',
                'libelleEcriture' => 'After concurrent update',
                'lignes' => [
                    ['compteId' => $bank, 'debitCentimes' => 200, 'creditCentimes' => 0],
                    ['compteId' => $client, 'debitCentimes' => 0, 'creditCentimes' => 200],
                ],
            ])->assertOk();
    }
}
