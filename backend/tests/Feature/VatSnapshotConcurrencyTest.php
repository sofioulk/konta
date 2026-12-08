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

class VatSnapshotConcurrencyTest extends TestCase
{
    // Fixtures are committed so the separate PHPUnit worker can see them.
    private ?User $owner = null;
    private array $accounts = [];
    private array $journals = [];

    protected function setUp(): void
    {
        parent::setUp();
        if (DB::getDriverName() !== 'mysql' || getenv('PHASE37B_WORKER_OWNER_ID')) {
            return;
        }
        $this->owner = User::factory()->create();
        InitialLedger::seed($this->owner);
        Sanctum::actingAs($this->owner);
        $this->accounts = Account::where('user_id', $this->owner->id)->pluck('id', 'numero_compte')
            ->map(fn ($id) => (string) $id)->all();
        $this->journals = Journal::where('user_id', $this->owner->id)->pluck('id', 'code_journal')
            ->map(fn ($id) => (string) $id)->all();
    }

    protected function tearDown(): void
    {
        if ($this->owner !== null) {
            DB::table('vat_snapshots')->where('user_id', $this->owner->id)->delete();
            DB::table('entry_lines')->where('user_id', $this->owner->id)->delete();
            foreach (DB::table('entries')->where('user_id', $this->owner->id)->orderByDesc('id')->pluck('id') as $id) {
                DB::table('entries')->where('user_id', $this->owner->id)->where('id', $id)->delete();
            }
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

    private function sale(): array
    {
        return $this->postJson('/api/ecritures', [
            'journalId' => $this->journals['VE'], 'dateEcriture' => '2026-12-01',
            'datePiece' => '2026-12-01', 'referencePiece' => 'CONCURRENT-SALE',
            'libelleEcriture' => 'Committed concurrent sale',
            'lignes' => [
                ['compteId' => $this->accounts['3421'], 'debitCentimes' => 120000, 'creditCentimes' => 0],
                ['compteId' => $this->accounts['7111'], 'debitCentimes' => 0, 'creditCentimes' => 100000],
                ['compteId' => $this->accounts['4455'], 'debitCentimes' => 0, 'creditCentimes' => 20000],
            ],
        ])->assertCreated()->json();
    }

    private function validate(array $entry): void
    {
        $this->withHeaders(['If-Match' => '"'.$entry['revision'].'"'])
            ->postJson('/api/ecritures/'.$entry['id'].'/valider')->assertOk();
    }

    private function snapshot(int $expected)
    {
        return $this->postJson('/api/declarations-tva', [
            'periodeDebut' => '2026-12-01', 'periodeFin' => '2026-12-31',
            'tvaFactureeAttendueCentimes' => $expected, 'tvaRecuperableAttendueCentimes' => 0,
        ]);
    }

    private function blockedWorker(string $action, array $entry, int $expectedStatus, int $expectedAmount, callable $parentAction, int $preview = 0): void
    {
        $marker = storage_path('app/phase37b-worker-'.$this->owner->id.'.flag');
        $worker = null;
        DB::beginTransaction();
        try {
            $parentConnection = (string) DB::selectOne('SELECT CONNECTION_ID() AS id')->id;
            User::whereKey($this->owner->id)->lockForUpdate()->firstOrFail();
            $environment = array_merge(getenv(), [
                'APP_ENV' => 'testing',
                'PHASE37B_WORKER_OWNER_ID' => (string) $this->owner->id,
                'PHASE37B_WORKER_ENTRY_ID' => $entry['id'],
                'PHASE37B_WORKER_REVISION' => $entry['revision'],
                'PHASE37B_WORKER_ACTION' => $action,
                'PHASE37B_WORKER_STATUS' => (string) $expectedStatus,
                'PHASE37B_WORKER_AMOUNT' => (string) $expectedAmount,
                'PHASE37B_WORKER_PREVIEW' => (string) $preview,
                'PHASE37B_WORKER_MARKER' => $marker,
            ]);
            $worker = IndependentWorker::start(['php', 'vendor/bin/phpunit', '--filter', 'test_worker_phase37b_action', '--no-progress'], $environment, base_path());
            $deadline = microtime(true) + 20;
            while (! file_exists($marker) && microtime(true) < $deadline) {
                usleep(100000);
            }
            $this->assertFileExists($marker);
            $this->assertNotSame($parentConnection, trim(file_get_contents($marker)));
            usleep(700000);
            $this->assertTrue($worker->running(), 'Worker did not wait on the owner lock.');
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

    public function test_validation_commits_first_and_waiting_snapshot_rejects_old_preview(): void
    {
        $this->requireMysql();
        $sale = $this->sale();
        $this->blockedWorker('snapshot', $sale, 409, 20000, function () use ($sale) {
            $this->validate($sale);
        });
        $this->assertSame(0, DB::table('vat_snapshots')->where('user_id', $this->owner->id)->count());
        $this->assertNotNull(DB::table('entries')->where('id', $sale['id'])->value('validated_at'));
    }

    public function test_snapshot_commits_first_and_waiting_validation_preserves_history(): void
    {
        $this->requireMysql();
        $sale = $this->sale();
        $this->blockedWorker('validate', $sale, 200, 0, function () {
            $this->snapshot(0)->assertCreated()->assertJsonPath('tvaCollecteeCentimes', 0);
        });
        $this->assertSame(1, DB::table('vat_snapshots')->where('user_id', $this->owner->id)->count());
        $this->assertSame(0, (int) DB::table('vat_snapshots')->where('user_id', $this->owner->id)->value('tva_collectee_centimes'));
        $this->assertNotNull(DB::table('entries')->where('id', $sale['id'])->value('validated_at'));
        $this->snapshot(20000)->assertCreated();
    }

    public function test_validated_reversal_commits_first_and_waiting_snapshot_detects_change(): void
    {
        $this->requireMysql();
        $sale = $this->sale();
        $this->validate($sale);
        $reversal = $this->postJson('/api/ecritures/'.$sale['id'].'/contrepasser', [
            'dateEcriture' => '2026-12-03', 'datePiece' => '2026-12-03',
            'referencePiece' => 'REV', 'libelleEcriture' => 'Concurrent correction',
        ])->assertCreated()->json();
        $this->blockedWorker('snapshot', $reversal, 409, 0, function () use ($reversal) {
            $this->validate($reversal);
        }, 20000);
        $this->assertSame(0, DB::table('vat_snapshots')->where('user_id', $this->owner->id)->count());
    }

    public function test_worker_phase37b_action(): void
    {
        $ownerId = getenv('PHASE37B_WORKER_OWNER_ID');
        if (! $ownerId) {
            $this->markTestSkipped('Only a parent MySQL concurrency test launches this worker.');
        }
        Sanctum::actingAs(User::findOrFail($ownerId));
        $connection = DB::selectOne('SELECT CONNECTION_ID() AS id')->id;
        IndependentWorker::markUserLockAttempt(getenv('PHASE37B_WORKER_MARKER'), (string) $connection);
        if (getenv('PHASE37B_WORKER_ACTION') === 'validate') {
            $this->withHeaders(['If-Match' => '"'.getenv('PHASE37B_WORKER_REVISION').'"'])
                ->postJson('/api/ecritures/'.getenv('PHASE37B_WORKER_ENTRY_ID').'/valider')
                ->assertStatus((int) getenv('PHASE37B_WORKER_STATUS'));
            return;
        }
        $this->postJson('/api/declarations-tva', [
            'periodeDebut' => '2026-12-01', 'periodeFin' => '2026-12-31',
            'tvaFactureeAttendueCentimes' => (int) getenv('PHASE37B_WORKER_PREVIEW'),
            'tvaRecuperableAttendueCentimes' => 0,
        ])->assertStatus((int) getenv('PHASE37B_WORKER_STATUS'))
            ->assertJsonPath('tvaCollecteeCentimes', (int) getenv('PHASE37B_WORKER_AMOUNT'));
    }
}
