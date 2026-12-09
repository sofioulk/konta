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

class RegistreConcurrencyTest extends TestCase
{
    // Independent processes need committed fixtures, so this class does not use RefreshDatabase.
    private ?User $owner = null;
    private array $accounts = [];
    private string $journal = '';

    protected function setUp(): void
    {
        parent::setUp();
        if (DB::getDriverName() !== 'mysql' || getenv('V2_REGISTER_WORKER_OWNER_ID')) {
            return;
        }
        $this->owner = User::factory()->create();
        InitialLedger::seed($this->owner);
        Sanctum::actingAs($this->owner);
        $this->accounts = Account::where('user_id', $this->owner->id)->pluck('id', 'numero_compte')
            ->map(fn ($id) => (string) $id)->all();
        $this->journal = (string) Journal::where('user_id', $this->owner->id)
            ->where('code_journal', 'OD')->value('id');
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
            $this->markTestSkipped('An independent MySQL reader and writer are required.');
        }
    }

    private function payload(int $amount, string $label): array
    {
        return [
            'journalId' => $this->journal, 'dateEcriture' => '2026-12-01',
            'datePiece' => '2026-12-01', 'referencePiece' => $label,
            'libelleEcriture' => $label,
            'lignes' => [
                ['compteId' => $this->accounts['5141'], 'debitCentimes' => $amount, 'creditCentimes' => 0],
                ['compteId' => $this->accounts['1117'], 'debitCentimes' => 0, 'creditCentimes' => $amount],
            ],
        ];
    }

    private function draft(): array
    {
        return $this->postJson('/api/ecritures', $this->payload(100, 'BEFORE'))
            ->assertCreated()->json();
    }

    private function updateDraft(array $draft): array
    {
        return $this->withHeaders(['If-Match' => '"'.$draft['revision'].'"'])
            ->putJson('/api/ecritures/'.$draft['id'], $this->payload(200, 'AFTER'))
            ->assertOk()->json();
    }

    private function interleave(string $mode, string $entryId, array $expected, callable $write): void
    {
        $marker = storage_path('app/v2-register-read-'.$this->owner->id.'.flag');
        $release = storage_path('app/v2-register-release-'.$this->owner->id.'.flag');
        $worker = null;
        try {
            $parentConnection = (string) DB::selectOne('SELECT CONNECTION_ID() AS id')->id;
            $environment = array_merge(getenv(), [
                'APP_ENV' => 'testing',
                'V2_REGISTER_WORKER_OWNER_ID' => (string) $this->owner->id,
                'V2_REGISTER_WORKER_MODE' => $mode,
                'V2_REGISTER_WORKER_ENTRY_ID' => $entryId,
                'V2_REGISTER_WORKER_EXPECTED' => json_encode($expected, JSON_THROW_ON_ERROR),
                'V2_REGISTER_WORKER_MARKER' => $marker,
                'V2_REGISTER_WORKER_RELEASE' => $release,
            ]);
            $worker = IndependentWorker::start(['php', 'vendor/bin/phpunit', '--filter', 'test_worker_v2_register_read', '--no-progress'], $environment, base_path());
            $deadline = microtime(true) + 20;
            while (! file_exists($marker) && microtime(true) < $deadline) {
                usleep(100000);
            }
            $this->assertFileExists($marker);
            $this->assertNotSame($parentConnection, trim(file_get_contents($marker)));
            $this->assertTrue($worker->running(), 'Reader did not pause between SELECT queries.');
            $write();
            $this->assertTrue($worker->running(), 'Reader finished before its barrier was released.');
            file_put_contents($release, 'continue');
            [$exit, $output] = $worker->wait(20);
            $this->assertSame(0, $exit, $output);
        } finally {
            @file_put_contents($release, 'continue');
            $worker?->stop();
            @unlink($marker);
            @unlink($release);
        }
    }

    public function test_register_snapshot_stays_complete_across_account_and_entry_commits(): void
    {
        $this->requireMysql();
        $draft = $this->draft();
        $before = $this->getJson('/api/registre')->assertOk()->json();
        $this->interleave('register', $draft['id'], $before, function () use ($draft) {
            $this->putJson('/api/comptes/'.$this->accounts['5141'], [
                'numeroCompte' => '5141', 'libelleCompte' => 'Changed while reader paused',
            ])->assertOk();
            $this->updateDraft($draft);
        });
        $after = $this->getJson('/api/registre')->assertOk()->json();
        $this->assertNotSame($before, $after);
        $this->assertSame('AFTER', $after['ecritures'][0]['libelleEcriture']);
        $this->assertSame(200, $after['ecritures'][0]['lignes'][0]['debitCentimes']);
    }

    public function test_detail_header_lines_and_etag_remain_coherent_during_replacement(): void
    {
        $this->requireMysql();
        $draft = $this->draft();
        $this->interleave('detail', $draft['id'], $draft, function () use ($draft) {
            $this->updateDraft($draft);
        });
        $after = $this->getJson('/api/ecritures/'.$draft['id'])->assertOk()->json();
        $this->assertSame('AFTER', $after['libelleEcriture']);
        $this->assertSame(200, $after['lignes'][0]['debitCentimes']);
        $this->assertNotSame($draft['revision'], $after['revision']);
    }

    public function test_entry_collection_header_and_lines_remain_coherent_during_replacement(): void
    {
        $this->requireMysql();
        $draft = $this->draft();
        $before = $this->getJson('/api/ecritures')->assertOk()->json();
        $this->interleave('entries', $draft['id'], $before, function () use ($draft) {
            $this->updateDraft($draft);
        });
        $after = $this->getJson('/api/ecritures')->assertOk()->json();
        $this->assertSame('AFTER', $after[0]['libelleEcriture']);
        $this->assertSame(200, $after[0]['lignes'][0]['debitCentimes']);
    }

    public function test_detail_keeps_complete_earlier_state_during_deletion(): void
    {
        $this->requireMysql();
        $draft = $this->draft();
        $this->interleave('detail', $draft['id'], $draft, function () use ($draft) {
            $this->withHeaders(['If-Match' => '"'.$draft['revision'].'"'])
                ->deleteJson('/api/ecritures/'.$draft['id'])->assertNoContent();
        });
        $this->getJson('/api/ecritures/'.$draft['id'])->assertNotFound();
    }

    public function test_other_owner_write_is_independent_of_reader_snapshot(): void
    {
        $this->requireMysql();
        $before = $this->getJson('/api/registre')->assertOk()->json();
        $other = User::factory()->create();
        InitialLedger::seed($other);
        try {
            $this->interleave('register', '', $before, function () use ($other) {
                Sanctum::actingAs($other);
                $this->postJson('/api/comptes', [
                    'numeroCompte' => '8999', 'libelleCompte' => 'Independent owner',
                ])->assertCreated();
                Sanctum::actingAs($this->owner);
            });
            $this->assertSame($before, $this->getJson('/api/registre')->assertOk()->json());
            Sanctum::actingAs($other);
            $this->getJson('/api/registre')->assertOk()->assertJsonCount(11, 'comptes');
        } finally {
            DB::table('accounts')->where('user_id', $other->id)->delete();
            DB::table('journals')->where('user_id', $other->id)->delete();
            DB::table('users')->where('id', $other->id)->delete();
            Sanctum::actingAs($this->owner);
        }
    }

    public function test_worker_v2_register_read(): void
    {
        $ownerId = getenv('V2_REGISTER_WORKER_OWNER_ID');
        if (! $ownerId) {
            $this->markTestSkipped('Only a parent MySQL consistency test launches this worker.');
        }
        Sanctum::actingAs(User::findOrFail($ownerId));
        $mode = getenv('V2_REGISTER_WORKER_MODE');
        $needle = $mode === 'register' ? 'from `accounts`' : 'from `entries`';
        $connection = DB::selectOne('SELECT CONNECTION_ID() AS id')->id;
        $paused = false;
        DB::listen(function ($event) use ($needle, $connection, &$paused) {
            if ($paused || ! str_contains($event->sql, $needle)) {
                return;
            }
            $paused = true;
            file_put_contents(getenv('V2_REGISTER_WORKER_MARKER'), (string) $connection);
            $deadline = microtime(true) + 20;
            while (! file_exists(getenv('V2_REGISTER_WORKER_RELEASE')) && microtime(true) < $deadline) {
                usleep(100000);
            }
            $this->assertFileExists(getenv('V2_REGISTER_WORKER_RELEASE'));
        });
        $expected = json_decode(getenv('V2_REGISTER_WORKER_EXPECTED'), true, 512, JSON_THROW_ON_ERROR);
        if ($mode === 'register') {
            $response = $this->getJson('/api/registre')->assertOk();
        } elseif ($mode === 'entries') {
            $response = $this->getJson('/api/ecritures')->assertOk();
        } else {
            $response = $this->getJson('/api/ecritures/'.getenv('V2_REGISTER_WORKER_ENTRY_ID'))->assertOk();
            $this->assertSame('"'.$expected['revision'].'"', $response->headers->get('ETag'));
        }
        $this->assertTrue($paused, 'Expected database query was not observed.');
        $this->assertSame($expected, $response->json());
    }
}
