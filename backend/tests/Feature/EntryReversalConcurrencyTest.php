<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\EntryLine;
use App\Models\Journal;
use App\Models\User;
use App\Support\InitialLedger;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\Support\IndependentWorker;
use Tests\TestCase;

class EntryReversalConcurrencyTest extends TestCase
{
    private ?User $owner = null;
    private array $accounts = [];
    private string $journal = '';

    protected function setUp(): void
    {
        parent::setUp();
        if (DB::getDriverName() !== 'mysql' || getenv('V2_REVERSAL_WORKER_OWNER_ID')) {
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
            DB::table('entries')->where('user_id', $this->owner->id)
                ->whereNotNull('contrepassation_de_id')->delete();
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
            $this->markTestSkipped('Independent committed MySQL processes are required.');
        }
    }

    private function original(): array
    {
        $draft = $this->postJson('/api/ecritures', [
            'journalId' => $this->journal, 'dateEcriture' => '2026-12-01',
            'libelleEcriture' => 'Committed source', 'referencePiece' => 'SRC', 'datePiece' => '2026-12-01',
            'lignes' => [
                ['compteId' => $this->accounts['3421'], 'debitCentimes' => 100, 'creditCentimes' => 0],
                ['compteId' => $this->accounts['7111'], 'debitCentimes' => 0, 'creditCentimes' => 100],
            ],
        ])->assertCreated()->json();
        return $this->withHeaders($this->etag($draft))
            ->postJson('/api/ecritures/'.$draft['id'].'/valider')->assertOk()->json();
    }

    private function etag(array $entry): array
    {
        return ['If-Match' => '"'.$entry['revision'].'"'];
    }

    private function reverse(array $original): array
    {
        return $this->postJson('/api/ecritures/'.$original['id'].'/contrepasser', [
            'dateEcriture' => '2026-12-02', 'libelleEcriture' => 'Concurrent correction',
            'referencePiece' => 'REV', 'datePiece' => '2026-12-02',
        ])->assertCreated()->json();
    }

    private function blockedWorker(string $action, array $entry, int $status, callable $parentAction): void
    {
        $marker = storage_path('app/v2-reversal-worker-'.$this->owner->id.'.flag');
        $worker = null;
        DB::beginTransaction();
        try {
            $parentConnection = (string) DB::selectOne('SELECT CONNECTION_ID() AS id')->id;
            User::whereKey($this->owner->id)->lockForUpdate()->firstOrFail();
            $environment = array_merge(getenv(), [
                'APP_ENV' => 'testing',
                'V2_REVERSAL_WORKER_OWNER_ID' => (string) $this->owner->id,
                'V2_REVERSAL_WORKER_ENTRY_ID' => $entry['id'],
                'V2_REVERSAL_WORKER_REVISION' => $entry['revision'],
                'V2_REVERSAL_WORKER_ACTION' => $action,
                'V2_REVERSAL_WORKER_STATUS' => (string) $status,
                'V2_REVERSAL_WORKER_MARKER' => $marker,
            ]);
            $worker = IndependentWorker::start(['php', 'vendor/bin/phpunit', '--filter', 'test_worker_v2_reversal_action', '--no-progress'], $environment, base_path());
            $deadline = microtime(true) + 20;
            while (! file_exists($marker) && microtime(true) < $deadline) {
                usleep(100000);
            }
            $this->assertFileExists($marker);
            $this->assertNotSame($parentConnection, trim(file_get_contents($marker)));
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

    public function test_competing_reversals_create_exactly_one_complete_draft(): void
    {
        $this->requireMysql();
        $original = $this->original();
        $this->blockedWorker('reverse', $original, 409, function () use ($original) {
            $this->reverse($original);
        });
        $children = DB::table('entries')->where('contrepassation_de_id', $original['id'])->get();
        $this->assertCount(1, $children);
        $this->assertSame(2, DB::table('entry_lines')->where('entry_id', $children[0]->id)->count());
        $this->assertSame(4, DB::table('entry_lines')->where('user_id', $this->owner->id)->count());
    }

    public function test_delete_then_waiting_reversal_observes_released_reservation(): void
    {
        $this->requireMysql();
        $original = $this->original();
        $old = $this->reverse($original);
        $this->blockedWorker('reverse', $original, 201, function () use ($old) {
            $this->withHeaders($this->etag($old))->deleteJson('/api/ecritures/'.$old['id'])->assertNoContent();
        });
        $children = DB::table('entries')->where('contrepassation_de_id', $original['id'])->get();
        $this->assertCount(1, $children);
        $this->assertNotSame($old['id'], (string) $children[0]->id);
        $this->assertSame(2, DB::table('entry_lines')->where('entry_id', $children[0]->id)->count());
        $this->assertSame(0, DB::table('entry_lines')->where('entry_id', $old['id'])->count());
        $this->assertNotNull(DB::table('entries')->where('id', $original['id'])->value('validated_at'));
    }

    public function test_waiting_validation_rejects_stale_linked_metadata_revision(): void
    {
        $this->requireMysql();
        $reversal = $this->reverse($this->original());
        $this->blockedWorker('validate', $reversal, 412, function () use ($reversal) {
            $this->withHeaders($this->etag($reversal))->putJson('/api/ecritures/'.$reversal['id'], [
                'journalId' => $this->journal, 'dateEcriture' => '2026-12-03',
                'libelleEcriture' => 'Edited while review waited',
                'referencePiece' => 'REV', 'datePiece' => '2026-12-03',
            ])->assertOk();
        });
        $this->assertNull(DB::table('entries')->where('id', $reversal['id'])->value('validated_at'));
    }

    public function test_waiting_validation_cannot_resurrect_deleted_linked_draft(): void
    {
        $this->requireMysql();
        $reversal = $this->reverse($this->original());
        $this->blockedWorker('validate', $reversal, 404, function () use ($reversal) {
            $this->withHeaders($this->etag($reversal))->deleteJson('/api/ecritures/'.$reversal['id'])->assertNoContent();
        });
        $this->assertSame(0, DB::table('entries')->where('id', $reversal['id'])->count());
        $this->assertSame(0, DB::table('entry_lines')->where('entry_id', $reversal['id'])->count());
    }

    public function test_insert_failure_rolls_back_header_lines_and_reservation(): void
    {
        $this->requireMysql();
        $original = $this->original();
        $fail = true;
        EntryLine::creating(function () use (&$fail) {
            if ($fail) {
                $fail = false;
                throw new \RuntimeException('Injected reversal line failure');
            }
        });
        try {
            $this->postJson('/api/ecritures/'.$original['id'].'/contrepasser', [
                'dateEcriture' => '2026-12-02', 'libelleEcriture' => 'Injected failure',
                'referencePiece' => 'REV', 'datePiece' => '2026-12-02',
            ])->assertStatus(500);
        } finally {
            EntryLine::flushEventListeners();
        }
        $this->assertSame(0, DB::table('entries')->where('contrepassation_de_id', $original['id'])->count());
        $this->assertSame(2, DB::table('entry_lines')->where('user_id', $this->owner->id)->count());
        $this->assertCount(2, $this->reverse($original)['lignes']);
    }

    public function test_worker_v2_reversal_action(): void
    {
        $ownerId = getenv('V2_REVERSAL_WORKER_OWNER_ID');
        if (! $ownerId) {
            $this->markTestSkipped('Only a parent MySQL concurrency test launches this worker.');
        }
        Sanctum::actingAs(User::findOrFail($ownerId));
        $connection = DB::selectOne('SELECT CONNECTION_ID() AS id')->id;
        IndependentWorker::markUserLockAttempt(getenv('V2_REVERSAL_WORKER_MARKER'), (string) $connection);
        $id = getenv('V2_REVERSAL_WORKER_ENTRY_ID');
        if (getenv('V2_REVERSAL_WORKER_ACTION') === 'reverse') {
            $response = $this->postJson('/api/ecritures/'.$id.'/contrepasser', [
                'dateEcriture' => '2026-12-04', 'libelleEcriture' => 'Worker correction',
                'referencePiece' => 'WORKER', 'datePiece' => '2026-12-04',
            ]);
        } else {
            $response = $this->withHeaders(['If-Match' => '"'.getenv('V2_REVERSAL_WORKER_REVISION').'"'])
                ->postJson('/api/ecritures/'.$id.'/valider');
        }
        $response->assertStatus((int) getenv('V2_REVERSAL_WORKER_STATUS'));
    }
}
