<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Journal;
use App\Models\User;
use App\Support\AccountingRules;
use App\Support\InitialLedger;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\Support\IndependentWorker;
use Tests\TestCase;

class EntryValidationConcurrencyTest extends TestCase
{
    // The parent and worker use separate PHP processes and committed MySQL fixtures.
    private ?User $owner = null;
    private array $accounts = [];
    private string $journal = '';

    protected function setUp(): void
    {
        parent::setUp();
        if (DB::getDriverName() !== 'mysql' || getenv('V2_VALIDATION_WORKER_OWNER_ID')) {
            return;
        }
        $this->owner = User::factory()->create();
        InitialLedger::seed($this->owner);
        Sanctum::actingAs($this->owner);
        $this->accounts = Account::where('user_id', $this->owner->id)->pluck('id', 'numero_compte')
            ->map(fn ($id) => (string) $id)->all();
        $this->journal = (string) Journal::where('user_id', $this->owner->id)
            ->where('code_journal', 'VE')->value('id');
    }

    protected function tearDown(): void
    {
        if ($this->owner !== null) {
            DB::table('entry_lines')->where('user_id', $this->owner->id)->delete();
            DB::table('entries')->where('user_id', $this->owner->id)->delete();
            DB::table('accounts')->where('user_id', $this->owner->id)->delete();
            DB::table('journals')->where('user_id', $this->owner->id)->delete();
            DB::table('users')->where('id', $this->owner->id)->delete();
        }
        parent::tearDown();
    }

    private function requireMysql(): void
    {
        if (DB::getDriverName() !== 'mysql') {
            $this->markTestSkipped('Two independent MySQL processes are required.');
        }
    }

    private function draft(int $amount = 100, string $reference = 'CONCURRENT'): array
    {
        return $this->postJson('/api/ecritures', [
            'journalId' => $this->journal, 'dateEcriture' => '2026-12-01',
            'libelleEcriture' => 'Committed concurrent draft',
            'referencePiece' => $reference, 'datePiece' => '2026-12-01',
            'lignes' => [
                ['compteId' => $this->accounts['3421'], 'debitCentimes' => $amount, 'creditCentimes' => 0],
                ['compteId' => $this->accounts['7111'], 'debitCentimes' => 0, 'creditCentimes' => $amount],
            ],
        ])->assertCreated()->json();
    }

    private function validate(array $entry)
    {
        return $this->withHeaders(['If-Match' => '"'.$entry['revision'].'"'])
            ->postJson('/api/ecritures/'.$entry['id'].'/valider');
    }

    private function withBlockedWorker(string $action, array $entry, int $expectedStatus, ?int $expectedNumber, callable $parentAction): void
    {
        $marker = storage_path('app/v2-validation-worker-'.$this->owner->id.'.flag');
        $worker = null;
        DB::beginTransaction();
        try {
            $connectionA = (string) DB::selectOne('SELECT CONNECTION_ID() AS id')->id;
            User::whereKey($this->owner->id)->lockForUpdate()->firstOrFail();
            $environment = array_merge(getenv(), [
                'APP_ENV' => 'testing',
                'V2_VALIDATION_WORKER_OWNER_ID' => (string) $this->owner->id,
                'V2_VALIDATION_WORKER_ENTRY_ID' => $entry['id'],
                'V2_VALIDATION_WORKER_REVISION' => $entry['revision'],
                'V2_VALIDATION_WORKER_ACTION' => $action,
                'V2_VALIDATION_WORKER_STATUS' => (string) $expectedStatus,
                'V2_VALIDATION_WORKER_NUMBER' => $expectedNumber === null ? '' : (string) $expectedNumber,
                'V2_VALIDATION_WORKER_ACCOUNT_ID' => $this->accounts['3421'],
                'V2_VALIDATION_WORKER_MARKER' => $marker,
            ]);
            $worker = IndependentWorker::start(['php', 'vendor/bin/phpunit', '--filter', 'test_worker_v2_validation_action', '--no-progress'], $environment, base_path());
            $deadline = microtime(true) + 20;
            while (! file_exists($marker) && microtime(true) < $deadline) {
                usleep(100000);
            }
            $this->assertFileExists($marker);
            $this->assertNotSame($connectionA, trim(file_get_contents($marker)));
            usleep(700000);
            $this->assertTrue($worker->running(), 'Worker did not wait for the owner lock.');
            $parentAction();
            DB::commit();

            [$exit, $output] = $worker->wait(20);
            $this->assertSame(0, $exit, $output);
        } finally {
            if (DB::transactionLevel() > 0) {
                DB::rollBack();
            }
            $worker?->stop();
            @unlink($marker);
        }
    }

    public function test_two_drafts_in_one_journal_get_consecutive_numbers(): void
    {
        $this->requireMysql();
        $first = $this->draft(100, 'FIRST');
        $second = $this->draft(200, 'SECOND');
        $this->withBlockedWorker('validate', $second, 200, 2, function () use ($first) {
            $this->assertSame(1, $this->validate($first)->assertOk()->json('numeroEcriture'));
        });
        $this->assertSame([1, 2], DB::table('entries')->where('user_id', $this->owner->id)
            ->whereNotNull('validated_at')->orderBy('numero_ecriture')->pluck('numero_ecriture')->all());
    }

    public function test_double_validation_of_one_draft_assigns_once_and_stale_worker_gets_412(): void
    {
        $this->requireMysql();
        $entry = $this->draft();
        $this->withBlockedWorker('validate', $entry, 412, null, function () use ($entry) {
            $this->validate($entry)->assertOk()->assertJsonPath('numeroEcriture', 1);
        });
        $this->assertSame(1, DB::table('entries')->where('id', $entry['id'])->value('numero_ecriture'));
        $this->assertSame(1, DB::table('entries')->where('user_id', $this->owner->id)
            ->whereNotNull('validated_at')->count());
    }

    public function test_obsolete_review_cannot_validate_a_modified_draft(): void
    {
        $this->requireMysql();
        $entry = $this->draft();
        $this->withBlockedWorker('validate', $entry, 412, null, function () use ($entry) {
            $this->withHeaders(['If-Match' => '"'.$entry['revision'].'"'])
                ->putJson('/api/ecritures/'.$entry['id'], [
                    'journalId' => $this->journal, 'dateEcriture' => '2026-12-01',
                    'libelleEcriture' => 'Revised before validation',
                    'referencePiece' => 'CONCURRENT', 'datePiece' => '2026-12-01',
                    'lignes' => [
                        ['compteId' => $this->accounts['3421'], 'debitCentimes' => 100, 'creditCentimes' => 0],
                        ['compteId' => $this->accounts['7111'], 'debitCentimes' => 0, 'creditCentimes' => 100],
                    ],
                ])->assertOk();
        });
        $this->assertNull(DB::table('entries')->where('id', $entry['id'])->value('validated_at'));
        $current = $this->getJson('/api/ecritures/'.$entry['id'])->assertOk()->json();
        $this->assertNotSame($entry['revision'], $current['revision']);
        $this->assertSame(1, $this->validate($current)->assertOk()->json('numeroEcriture'));
    }

    public function test_deleted_draft_cannot_be_resurrected_by_waiting_validation(): void
    {
        $this->requireMysql();
        $entry = $this->draft();
        $this->withBlockedWorker('validate', $entry, 404, null, function () use ($entry) {
            $this->withHeaders(['If-Match' => '"'.$entry['revision'].'"'])
                ->deleteJson('/api/ecritures/'.$entry['id'])->assertNoContent();
        });
        $this->assertSame(0, DB::table('entries')->where('id', $entry['id'])->count());
        $this->assertSame(0, DB::table('entry_lines')->where('entry_id', $entry['id'])->count());
    }

    public function test_account_mutation_waiting_for_validation_sees_new_protection(): void
    {
        $this->requireMysql();
        $entry = $this->draft();
        $this->withBlockedWorker('account_update', $entry, 409, null, function () use ($entry) {
            $this->validate($entry)->assertOk();
        });
        $this->assertSame('Clients', DB::table('accounts')->where('id', $this->accounts['3421'])->value('libelle_compte'));
        $this->assertSame(1, DB::table('entries')->where('id', $entry['id'])->value('numero_ecriture'));
    }

    public function test_near_capacity_concurrent_validations_cannot_both_succeed(): void
    {
        $this->requireMysql();
        $history = $this->draft(AccountingRules::MAX - 1, 'HISTORY');
        $this->validate($history)->assertOk();
        $first = $this->draft(1, 'LAST-CAPACITY');
        $second = $this->draft(1, 'OVER-CAPACITY');
        $this->withBlockedWorker('validate', $second, 422, null, function () use ($first) {
            $this->assertSame(2, $this->validate($first)->assertOk()->json('numeroEcriture'));
        });
        $this->assertNull(DB::table('entries')->where('id', $second['id'])->value('numero_ecriture'));
        $this->assertSame(2, DB::table('entries')->where('user_id', $this->owner->id)
            ->whereNotNull('validated_at')->count());
    }

    public function test_failed_validation_does_not_consume_number_for_waiting_draft(): void
    {
        $this->requireMysql();
        $invalid = $this->draft(100, 'INVALID');
        $line = DB::table('entry_lines')->where('entry_id', $invalid['id'])->orderBy('ordre')->first();
        DB::table('entry_lines')->where('id', $line->id)->update(['debit_centimes' => 99]);
        $invalid = $this->getJson('/api/ecritures/'.$invalid['id'])->json();
        $valid = $this->draft(100, 'VALID');
        $this->withBlockedWorker('validate', $valid, 200, 1, function () use ($invalid) {
            $this->validate($invalid)->assertUnprocessable();
        });
        $this->assertNull(DB::table('entries')->where('id', $invalid['id'])->value('numero_ecriture'));
        $this->assertSame(1, DB::table('entries')->where('id', $valid['id'])->value('numero_ecriture'));
    }

    public function test_worker_v2_validation_action(): void
    {
        $ownerId = getenv('V2_VALIDATION_WORKER_OWNER_ID');
        if (! $ownerId) {
            $this->markTestSkipped('Only a parent MySQL concurrency test launches this worker.');
        }
        Sanctum::actingAs(User::findOrFail($ownerId));
        $connection = DB::selectOne('SELECT CONNECTION_ID() AS id')->id;
        IndependentWorker::markUserLockAttempt(getenv('V2_VALIDATION_WORKER_MARKER'), (string) $connection);
        if (getenv('V2_VALIDATION_WORKER_ACTION') === 'account_update') {
            $this->putJson('/api/comptes/'.getenv('V2_VALIDATION_WORKER_ACCOUNT_ID'), [
                'numeroCompte' => '3421', 'libelleCompte' => 'Changed after validation',
            ])->assertStatus((int) getenv('V2_VALIDATION_WORKER_STATUS'));
            return;
        }
        $response = $this->withHeaders(['If-Match' => '"'.getenv('V2_VALIDATION_WORKER_REVISION').'"'])
            ->postJson('/api/ecritures/'.getenv('V2_VALIDATION_WORKER_ENTRY_ID').'/valider');
        $response->assertStatus((int) getenv('V2_VALIDATION_WORKER_STATUS'));
        $expectedNumber = getenv('V2_VALIDATION_WORKER_NUMBER');
        if ($expectedNumber !== false && $expectedNumber !== '') {
            $response->assertJsonPath('numeroEcriture', (int) $expectedNumber);
        }
    }
}
