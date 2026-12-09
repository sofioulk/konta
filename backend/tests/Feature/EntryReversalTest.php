<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Entry;
use App\Models\Journal;
use App\Models\User;
use App\Support\AccountingRules;
use App\Support\InitialLedger;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EntryReversalTest extends TestCase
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
        $this->accounts = Account::where('user_id', $this->owner->id)->pluck('id', 'numero_compte')
            ->map(fn ($id) => (string) $id)->all();
        $this->journals = Journal::where('user_id', $this->owner->id)->pluck('id', 'code_journal')
            ->map(fn ($id) => (string) $id)->all();
    }

    private function sale(int $amount = 120000): array
    {
        $tax = intdiv($amount, 6);
        return $this->postJson('/api/ecritures', [
            'journalId' => $this->journals['VE'], 'dateEcriture' => '2026-12-05',
            'libelleEcriture' => 'Fictional sale', 'referencePiece' => 'SALE-1', 'datePiece' => '2026-12-05',
            'lignes' => [
                ['compteId' => $this->accounts['3421'], 'debitCentimes' => $amount, 'creditCentimes' => 0],
                ['compteId' => $this->accounts['7111'], 'debitCentimes' => 0, 'creditCentimes' => $amount - $tax],
                ['compteId' => $this->accounts['4455'], 'debitCentimes' => 0, 'creditCentimes' => $tax],
            ],
        ])->assertCreated()->json();
    }

    private function validate(array $entry): array
    {
        return $this->withHeaders(['If-Match' => '"'.$entry['revision'].'"'])
            ->postJson('/api/ecritures/'.$entry['id'].'/valider')->assertOk()->json();
    }

    private function reverse(array $original, array $changes = []): array
    {
        return $this->postJson('/api/ecritures/'.$original['id'].'/contrepasser', [
            'dateEcriture' => '2026-12-10', 'libelleEcriture' => 'Correcting the fictional sale',
            ...$changes,
        ])->assertCreated()->json();
    }

    private function etag(array $entry): array
    {
        return ['If-Match' => '"'.$entry['revision'].'"'];
    }

    public function test_exact_three_line_inverse_is_a_separate_draft_and_preserves_original(): void
    {
        $original = $this->validate($this->sale());
        $beforeEntry = DB::table('entries')->where('id', $original['id'])->first();
        $beforeLines = DB::table('entry_lines')->where('entry_id', $original['id'])->orderBy('ordre')->get()->all();
        $reversal = $this->reverse($original, ['referencePiece' => null]);
        $this->assertNotSame($original['id'], $reversal['id']);
        $this->assertSame($original['id'], $reversal['contrepassationDeId']);
        $this->assertSame($this->journals['OD'], $reversal['journalId']);
        $this->assertSame('2026-12-10', $reversal['dateEcriture']);
        $this->assertSame('Correcting the fictional sale', $reversal['libelleEcriture']);
        $this->assertNull($reversal['referencePiece']);
        $this->assertNull($reversal['datePiece']);
        $this->assertNull($reversal['numeroEcriture']);
        $this->assertNull($reversal['validatedAt']);
        $this->assertCount(3, $reversal['lignes']);
        foreach ($original['lignes'] as $index => $line) {
            $inverse = $reversal['lignes'][$index];
            $this->assertNotSame($line['id'], $inverse['id']);
            $this->assertSame($line['compteId'], $inverse['compteId']);
            $this->assertSame($line['ordre'], $inverse['ordre']);
            $this->assertSame($line['creditCentimes'], $inverse['debitCentimes']);
            $this->assertSame($line['debitCentimes'], $inverse['creditCentimes']);
        }
        $this->assertEquals($beforeEntry, DB::table('entries')->where('id', $original['id'])->first());
        $this->assertEquals($beforeLines, DB::table('entry_lines')->where('entry_id', $original['id'])->orderBy('ordre')->get()->all());
        $this->assertSame($original, $this->getJson('/api/ecritures/'.$original['id'])->assertOk()->json());
    }

    public function test_journal_metadata_authorization_and_rejected_fields(): void
    {
        $draft = $this->sale();
        $path = '/api/ecritures/'.$draft['id'].'/contrepasser';
        $this->postJson($path, ['dateEcriture' => '2026-12-10', 'libelleEcriture' => 'Draft'])->assertStatus(409);
        $original = $this->validate($draft);
        $this->postJson('/api/ecritures/999999999/contrepasser', [
            'dateEcriture' => '2026-12-10', 'libelleEcriture' => 'Missing',
        ])->assertNotFound();
        foreach (['lignes', 'user_id', 'utilisateurId', 'contrepassationDeId', 'numeroEcriture', 'validatedAt', 'status', 'revision'] as $field) {
            $this->postJson($path, [
                'dateEcriture' => '2026-12-10', 'libelleEcriture' => 'Injected', $field => [],
            ])->assertUnprocessable();
        }
        foreach ([
            ['dateEcriture' => '2026-02-30', 'libelleEcriture' => 'Invalid'],
            ['dateEcriture' => '2026-12-10', 'libelleEcriture' => '   '],
            ['dateEcriture' => '2026-12-10', 'libelleEcriture' => 'Valid', 'referencePiece' => ''],
            ['dateEcriture' => '2026-12-10', 'libelleEcriture' => 'Valid', 'referencePiece' => '   '],
            ['dateEcriture' => '2026-12-10', 'libelleEcriture' => 'Valid', 'journalId' => '0001'],
            ['dateEcriture' => '2026-12-10', 'libelleEcriture' => 'Valid', 'datePiece' => '2026-02-30'],
        ] as $body) {
            $this->postJson($path, $body)->assertUnprocessable();
        }
        $other = User::factory()->create();
        InitialLedger::seed($other);
        $foreignJournal = (string) Journal::where('user_id', $other->id)->where('code_journal', 'OD')->value('id');
        $this->postJson($path, [
            'dateEcriture' => '2026-12-10', 'libelleEcriture' => 'Foreign journal', 'journalId' => $foreignJournal,
        ])->assertUnprocessable();
        Sanctum::actingAs($other);
        $this->postJson($path, ['dateEcriture' => '2026-12-10', 'libelleEcriture' => 'Foreign original'])->assertNotFound();
        $this->app['auth']->forgetGuards();
        $this->postJson($path)->assertUnauthorized();
        Sanctum::actingAs($this->owner);
        $reversal = $this->reverse($original, [
            'journalId' => $this->journals['VE'], 'referencePiece' => 'REV-1', 'datePiece' => '2026-12-10',
        ]);
        $this->assertSame($this->journals['VE'], $reversal['journalId']);
        $this->assertSame('REV-1', $reversal['referencePiece']);
        $this->assertSame('2026-12-10', $reversal['datePiece']);
        $this->postJson($path, ['dateEcriture' => '2026-12-11', 'libelleEcriture' => 'Second'])->assertStatus(409);
        $this->assertSame(1, DB::table('entries')->where('contrepassation_de_id', $original['id'])->count());
    }

    public function test_linked_draft_allows_only_reviewed_metadata_and_deletion_releases_reservation(): void
    {
        $original = $this->validate($this->sale());
        $reversal = $this->reverse($original);
        $path = '/api/ecritures/'.$reversal['id'];
        $body = [
            'journalId' => $this->journals['VE'], 'dateEcriture' => '2027-01-04',
            'libelleEcriture' => 'Correction in later month',
            'referencePiece' => 'REV-2', 'datePiece' => '2027-01-04',
        ];
        $this->withoutHeader('If-Match')->putJson($path, $body)->assertStatus(428);
        $this->withHeaders(['If-Match' => '"'.str_repeat('0', 64).'"'])->putJson($path, $body)->assertStatus(412);
        foreach (['lignes' => $reversal['lignes'], 'contrepassationDeId' => $original['id']] as $field => $value) {
            $this->withHeaders($this->etag($reversal))->putJson($path, [...$body, $field => $value])->assertUnprocessable();
        }
        $beforeLines = DB::table('entry_lines')->where('entry_id', $reversal['id'])->orderBy('ordre')->get()->all();
        $updated = $this->withHeaders($this->etag($reversal))->putJson($path, $body)->assertOk()->json();
        $this->assertSame($body['journalId'], $updated['journalId']);
        $this->assertSame($body['dateEcriture'], $updated['dateEcriture']);
        $this->assertSame($reversal['lignes'], $updated['lignes']);
        $this->assertEquals($beforeLines, DB::table('entry_lines')->where('entry_id', $reversal['id'])->orderBy('ordre')->get()->all());
        $this->withHeaders($this->etag($reversal))->deleteJson($path)->assertStatus(412);
        $this->withoutHeader('If-Match')->deleteJson($path)->assertStatus(428);
        $this->withHeaders($this->etag($updated))->deleteJson($path)->assertNoContent();
        $this->assertSame(0, DB::table('entry_lines')->where('entry_id', $reversal['id'])->count());
        $this->assertSame(0, DB::table('entries')->where('contrepassation_de_id', $original['id'])->count());
        $this->assertSame($original, $this->getJson('/api/ecritures/'.$original['id'])->json());
        $replacement = $this->reverse($original);
        $this->assertNotSame($reversal['id'], $replacement['id']);
    }

    public function test_validation_rechecks_exact_inverse_and_reversal_of_reversal(): void
    {
        $a = $this->validate($this->sale());
        $b = $this->reverse($a);
        $this->withHeaders($this->etag($b))->postJson('/api/ecritures/'.$b['id'].'/valider')->assertUnprocessable();
        $b = $this->withHeaders($this->etag($b))->putJson('/api/ecritures/'.$b['id'], [
            'journalId' => $this->journals['OD'], 'dateEcriture' => '2026-12-10',
            'libelleEcriture' => 'Correcting the fictional sale',
            'referencePiece' => 'REV-3', 'datePiece' => '2026-12-10',
        ])->assertOk()->json();
        $lineId = $b['lignes'][0]['id'];
        $taxLineId = $b['lignes'][2]['id'];
        DB::table('entry_lines')->where('id', $lineId)->update(['credit_centimes' => 119999]);
        DB::table('entry_lines')->where('id', $taxLineId)->update(['debit_centimes' => 19999]);
        $corrupt = $this->getJson('/api/ecritures/'.$b['id'])->json();
        $this->withHeaders($this->etag($corrupt))->postJson('/api/ecritures/'.$b['id'].'/valider')
            ->assertUnprocessable()->assertJsonValidationErrors('lignes.0');
        $this->assertNull(DB::table('entries')->where('id', $b['id'])->value('validated_at'));
        DB::table('entry_lines')->where('id', $lineId)->update(['credit_centimes' => 120000]);
        DB::table('entry_lines')->where('id', $taxLineId)->update(['debit_centimes' => 20000]);
        DB::table('entry_lines')->where('id', $lineId)->update(['account_id' => $this->accounts['5141']]);
        $wrongAccount = $this->getJson('/api/ecritures/'.$b['id'])->assertOk()->json();
        $this->withHeaders($this->etag($wrongAccount))->postJson('/api/ecritures/'.$b['id'].'/valider')
            ->assertUnprocessable()->assertJsonValidationErrors('lignes.0.compteId');
        DB::table('entry_lines')->where('id', $lineId)->update(['account_id' => $a['lignes'][0]['compteId']]);
        $b = $this->getJson('/api/ecritures/'.$b['id'])->json();
        $b = $this->validate($b);
        $this->assertSame(1, $b['numeroEcriture']);
        $this->assertSame($b, $this->validate($b));
        $this->withHeaders($this->etag($b))->putJson('/api/ecritures/'.$b['id'], [])->assertStatus(409);
        $this->withHeaders($this->etag($b))->deleteJson('/api/ecritures/'.$b['id'])->assertStatus(409);
        $c = $this->reverse($b, ['referencePiece' => 'REV-4', 'datePiece' => '2027-01-05', 'dateEcriture' => '2027-01-05']);
        $c = $this->validate($c);
        $this->assertSame($b['id'], $c['contrepassationDeId']);
        $this->assertSame($a['lignes'][0]['debitCentimes'], $c['lignes'][0]['debitCentimes']);
        $this->assertSame($a['lignes'][1]['creditCentimes'], $c['lignes'][1]['creditCentimes']);
        $this->assertSame(3, DB::table('entries')->where('user_id', $this->owner->id)->whereNotNull('validated_at')->count());
        $this->assertSame($a, $this->getJson('/api/ecritures/'.$a['id'])->json());
        $this->assertSame($b, $this->getJson('/api/ecritures/'.$b['id'])->json());
        $this->assertSame($c, $this->getJson('/api/ecritures/'.$c['id'])->json());
    }

    public function test_full_ancestor_headers_remain_checked_but_only_local_lines_are_loaded(): void
    {
        $a = $this->validate($this->sale());
        $b = $this->validate($this->reverse($a, ['referencePiece' => 'B', 'datePiece' => '2026-12-10']));
        $c = $this->reverse($b, ['referencePiece' => 'C', 'datePiece' => '2026-12-10']);
        // Simulate an unavailable scoped ancestor without disabling foreign keys.
        $scopes = Entry::getAllGlobalScopes();
        Entry::addGlobalScope('synthetic_unavailable_ancestor', fn ($query) => $query->where('entries.id', '!=', $a['id']));
        try {
            $this->withHeaders($this->etag($c))->postJson('/api/ecritures/'.$c['id'].'/valider')
                ->assertUnprocessable()->assertJsonPath('message', 'L’écriture d’origine de la contrepassation est indisponible.');
        } finally {
            Entry::setAllGlobalScopes($scopes);
        }
        $header = DB::table('entries')->where('id', $a['id'])->first();
        DB::table('entries')->where('id', $a['id'])->update(['validated_at' => null, 'numero_ecriture' => null]);
        $this->withHeaders($this->etag($c))->postJson('/api/ecritures/'.$c['id'].'/valider')
            ->assertUnprocessable()->assertJsonPath('message', 'L’écriture d’origine de la contrepassation doit être validée.');
        $this->assertNull(DB::table('entries')->where('id', $c['id'])->value('validated_at'));
        DB::table('entries')->where('id', $a['id'])->update([
            'validated_at' => $header->validated_at, 'numero_ecriture' => $header->numero_ecriture,
        ]);

        $lineQueries = [];
        DB::listen(function ($query) use (&$lineQueries) {
            if (str_starts_with($query->sql, 'select * from') && str_contains($query->sql, 'entry_lines')) {
                $lineQueries[] = array_map('strval', $query->bindings);
            }
        });
        $validated = $this->validate($c);
        $this->assertSame($b['id'], $validated['contrepassationDeId']);
        $this->assertSame($c['lignes'], $validated['lignes']);
        $this->assertCount(1, $lineQueries);
        $this->assertEqualsCanonicalizing([$c['id'], $b['id']], $lineQueries[0]);
        $this->assertNotContains($a['id'], $lineQueries[0]);
    }

    public function test_reversal_counts_positive_capacity_and_failed_validation_stays_draft(): void
    {
        $a = $this->validate($this->sale(AccountingRules::MAX - 1));
        $b = $this->reverse($a, ['referencePiece' => 'CAPACITY', 'datePiece' => '2026-12-10']);
        $this->withHeaders($this->etag($b))->postJson('/api/ecritures/'.$b['id'].'/valider')
            ->assertUnprocessable()->assertJsonValidationErrors('capacite');
        $this->assertNull(DB::table('entries')->where('id', $b['id'])->value('numero_ecriture'));
        $this->assertNull(DB::table('entries')->where('id', $b['id'])->value('validated_at'));
    }

    public function test_self_and_cyclic_persisted_links_cannot_be_validated(): void
    {
        $a = $this->validate($this->sale());
        $b = $this->reverse($a, ['referencePiece' => 'B', 'datePiece' => '2026-12-10']);
        DB::table('entries')->where('id', $b['id'])->update(['contrepassation_de_id' => $b['id']]);
        $self = $this->getJson('/api/ecritures/'.$b['id'])->json();
        $this->withHeaders($this->etag($self))->postJson('/api/ecritures/'.$b['id'].'/valider')->assertStatus(422);
        DB::table('entries')->where('id', $b['id'])->update(['contrepassation_de_id' => $a['id']]);
        $b = $this->getJson('/api/ecritures/'.$b['id'])->json();
        $b = $this->validate($b);
        $c = $this->reverse($b, ['referencePiece' => 'C', 'datePiece' => '2026-12-10']);
        DB::table('entries')->where('id', $b['id'])->update(['contrepassation_de_id' => $c['id']]);
        $cyclic = $this->getJson('/api/ecritures/'.$c['id'])->json();
        $this->withHeaders($this->etag($cyclic))->postJson('/api/ecritures/'.$c['id'].'/valider')->assertStatus(422);
        $this->assertNull(DB::table('entries')->where('id', $c['id'])->value('validated_at'));
        DB::table('entries')->where('id', $b['id'])->update(['contrepassation_de_id' => $a['id']]);
    }

    public function test_same_and_following_month_effects_use_only_persisted_validated_entries(): void
    {
        $a = $this->validate($this->sale());
        $b = $this->reverse($a, ['referencePiece' => 'REV-SAME', 'datePiece' => '2026-12-10']);
        $net = fn (string $month) => DB::table('entry_lines as l')->join('entries as e', 'e.id', '=', 'l.entry_id')
            ->where('e.user_id', $this->owner->id)->whereNotNull('e.validated_at')
            ->where('e.date_ecriture', 'like', $month.'%')
            ->select('l.account_id', DB::raw('SUM(l.debit_centimes - l.credit_centimes) AS net'))
            ->groupBy('l.account_id')->pluck('net', 'l.account_id')->map(fn ($amount) => (int) $amount)->all();
        $this->assertSame(120000, $net('2026-12')[$this->accounts['3421']]);
        $b = $this->validate($b);
        foreach ($net('2026-12') as $amount) {
            $this->assertSame(0, $amount);
        }
        $c = $this->reverse($b, [
            'dateEcriture' => '2027-01-05', 'referencePiece' => 'REV-NEXT', 'datePiece' => '2027-01-05',
        ]);
        $c = $this->validate($c);
        foreach ($net('2026-12') as $amount) {
            $this->assertSame(0, $amount);
        }
        $this->assertSame(120000, $net('2027-01')[$this->accounts['3421']]);
        $this->assertSame(3, DB::table('entries')->where('user_id', $this->owner->id)->whereNotNull('validated_at')->count());
    }

    public function test_direct_reversal_in_following_month_preserves_both_monthly_movements(): void
    {
        $a = $this->validate($this->sale());
        $b = $this->reverse($a, [
            'dateEcriture' => '2027-01-05', 'referencePiece' => 'REV-FOLLOWING', 'datePiece' => '2027-01-05',
        ]);
        $b = $this->validate($b);
        $net = fn (string $month, string $account) => (int) DB::table('entry_lines as l')
            ->join('entries as e', 'e.id', '=', 'l.entry_id')
            ->where('e.user_id', $this->owner->id)->whereNotNull('e.validated_at')
            ->where('e.date_ecriture', 'like', $month.'%')
            ->where('l.account_id', $this->accounts[$account])
            ->selectRaw('SUM(l.debit_centimes - l.credit_centimes) AS net')->value('net');
        foreach (['3421' => 120000, '7111' => -100000, '4455' => -20000] as $account => $december) {
            $this->assertSame($december, $net('2026-12', $account));
            $this->assertSame(-$december, $net('2027-01', $account));
        }
        $this->assertSame($a, $this->getJson('/api/ecritures/'.$a['id'])->json());
        $this->assertSame($b, $this->getJson('/api/ecritures/'.$b['id'])->json());
    }
}
