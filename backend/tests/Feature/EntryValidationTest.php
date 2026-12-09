<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Journal;
use App\Models\User;
use App\Support\AccountingRules;
use App\Support\InitialLedger;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EntryValidationTest extends TestCase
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

    private function payload(string $journal = 'VE', int $amount = 100, string $date = '2026-12-01'): array
    {
        return [
            'journalId' => $this->journals[$journal],
            'dateEcriture' => $date,
            'libelleEcriture' => 'Synthetic entry',
            'lignes' => [
                ['compteId' => $this->accounts['3421'], 'debitCentimes' => $amount, 'creditCentimes' => 0],
                ['compteId' => $this->accounts['7111'], 'debitCentimes' => 0, 'creditCentimes' => $amount],
            ],
        ];
    }

    private function draft(string $journal = 'VE', int $amount = 100, string $date = '2026-12-01'): array
    {
        return $this->postJson('/api/ecritures', $this->payload($journal, $amount, $date))->assertCreated()->json();
    }

    private function complete(array $draft, string $journal = 'VE', ?int $amount = null, string $date = '2026-12-01', string $reference = 'DOC-1'): array
    {
        $amount ??= $draft['lignes'][0]['debitCentimes'];
        return $this->withHeaders($this->etag($draft))
            ->putJson('/api/ecritures/'.$draft['id'], [
                ...$this->payload($journal, $amount, $date),
                'referencePiece' => $reference, 'datePiece' => $date,
            ])->assertOk()->json();
    }

    private function etag(array $entry): array
    {
        return ['If-Match' => '"'.$entry['revision'].'"'];
    }

    private function validate(array $entry, array $body = [])
    {
        return $this->withHeaders($this->etag($entry))
            ->postJson('/api/ecritures/'.$entry['id'].'/valider', $body);
    }

    public function test_validation_preserves_entry_and_lines_changes_revision_and_is_repeatable(): void
    {
        $draft = $this->draft();
        $this->assertNull($draft['numeroEcriture']);
        $this->assertNull($draft['validatedAt']);
        $this->validate($draft)->assertUnprocessable();
        $completed = $this->complete($draft);
        $lineIds = array_column($completed['lignes'], 'id');
        $saved = $this->validate($completed)->assertOk()->json();
        $this->assertSame($completed['id'], $saved['id']);
        $this->assertSame($lineIds, array_column($saved['lignes'], 'id'));
        $this->assertSame(1, $saved['numeroEcriture']);
        $this->assertNotNull($saved['validatedAt']);
        $this->assertNotSame($completed['revision'], $saved['revision']);
        $this->assertSame(1, DB::table('entries')->where('id', $saved['id'])->value('numero_ecriture'));
        $this->assertSame(2, DB::table('entry_lines')->where('entry_id', $saved['id'])->count());

        $before = DB::table('entries')->where('id', $saved['id'])->first();
        $this->assertSame($saved, $this->validate($saved)->assertOk()->json());
        $this->assertEquals($before, DB::table('entries')->where('id', $saved['id'])->first());
        $this->validate($completed)->assertStatus(412)
            ->assertJsonPath('message', 'La révision de l’écriture a changé. Rechargez-la avant de continuer.');
        $this->withHeaders($this->etag($saved))
            ->putJson('/api/ecritures/'.$saved['id'], $this->payload())->assertStatus(409)
            ->assertJsonPath('message', 'Une écriture validée ne peut plus être modifiée.');
        $this->withHeaders($this->etag($completed))
            ->deleteJson('/api/ecritures/'.$saved['id'])->assertStatus(409);
        foreach (['3421', '7111'] as $number) {
            $account = $this->accounts[$number];
            $this->putJson('/api/comptes/'.$account, [
                'numeroCompte' => $number, 'libelleCompte' => 'Changed',
            ])->assertStatus(409);
            $this->deleteJson('/api/comptes/'.$account)->assertStatus(409);
        }
    }

    public function test_preconditions_authorization_and_payload_injection(): void
    {
        $draft = $this->complete($this->draft());
        $path = '/api/ecritures/'.$draft['id'].'/valider';
        $this->withoutHeader('If-Match')->postJson($path)->assertStatus(428)
            ->assertJsonPath('message', 'La révision de l’écriture est requise dans l’en-tête If-Match.');
        foreach (['*', 'garbage', '"'.str_repeat('0', 64).'"'] as $header) {
            $this->withHeaders(['If-Match' => $header])->postJson($path)->assertStatus(412);
        }
        foreach ([
            ['validatedAt' => '2026-12-01T00:00:00Z'],
            ['numeroEcriture' => 12],
            ['referencePiece' => 'INJECTED'],
            ['lignes' => []],
        ] as $body) {
            $this->validate($draft, $body)->assertUnprocessable()
                ->assertJsonPath('errors.entry.0', 'La validation n’accepte aucun champ modifiable.');
        }
        $this->assertNull(DB::table('entries')->where('id', $draft['id'])->value('validated_at'));

        $other = User::factory()->create();
        InitialLedger::seed($other);
        Sanctum::actingAs($other);
        $this->postJson($path)->assertNotFound();
        $this->withHeaders($this->etag($draft))->postJson($path)->assertNotFound();
        Sanctum::actingAs($this->owner);
        $this->app['auth']->forgetGuards();
        $this->postJson($path)->assertUnauthorized();
    }

    public function test_numbering_is_per_journal_per_owner_and_continues_across_years(): void
    {
        $failed = $this->draft();
        $this->validate($failed)->assertUnprocessable();
        $ve1 = $this->complete($this->draft(), reference: 'SAME');
        $ve2 = $this->complete($this->draft(date: '2027-01-01'), date: '2027-01-01', reference: 'SAME');
        $bq = $this->complete($this->draft('BQ'), 'BQ');
        $this->assertSame(1, $this->validate($ve1)->assertOk()->json('numeroEcriture'));
        $this->assertSame(2, $this->validate($ve2)->assertOk()->json('numeroEcriture'));
        $this->assertSame(1, $this->validate($bq)->assertOk()->json('numeroEcriture'));
        $this->assertNull(DB::table('entries')->where('id', $failed['id'])->value('numero_ecriture'));

        $other = User::factory()->create();
        InitialLedger::seed($other);
        Sanctum::actingAs($other);
        $otherAccounts = Account::where('user_id', $other->id)->pluck('id', 'numero_compte')
            ->map(fn ($id) => (string) $id)->all();
        $otherJournal = (string) Journal::where('user_id', $other->id)->where('code_journal', 'VE')->value('id');
        $otherDraft = $this->postJson('/api/ecritures', [
            'journalId' => $otherJournal, 'dateEcriture' => '2026-12-01',
            'libelleEcriture' => 'Other owner', 'referencePiece' => 'SAME', 'datePiece' => '2026-12-01',
            'lignes' => [
                ['compteId' => $otherAccounts['3421'], 'debitCentimes' => 100, 'creditCentimes' => 0],
                ['compteId' => $otherAccounts['7111'], 'debitCentimes' => 0, 'creditCentimes' => 100],
            ],
        ])->assertCreated()->json();
        $this->assertSame(1, $this->validate($otherDraft)->assertOk()->json('numeroEcriture'));
    }

    public function test_persisted_invalid_lines_are_rejected_without_partial_validation(): void
    {
        $cases = ['unbalanced', 'one_line', 'same_account', 'order_gap', 'wrong_type'];
        if (DB::getDriverName() === 'sqlite') {
            $cases = [...$cases, 'negative', 'both_sides'];
        }
        foreach ($cases as $case) {
            $draft = $this->complete($this->draft(), reference: 'DOC-'.$case);
            $lines = DB::table('entry_lines')->where('entry_id', $draft['id'])->orderBy('ordre')->get();
            match ($case) {
                'unbalanced' => DB::table('entry_lines')->where('id', $lines[1]->id)->update(['credit_centimes' => 99]),
                'one_line' => DB::table('entry_lines')->where('id', $lines[1]->id)->delete(),
                'same_account' => DB::table('entry_lines')->where('id', $lines[1]->id)->update(['account_id' => $lines[0]->account_id]),
                'order_gap' => DB::table('entry_lines')->where('id', $lines[1]->id)->update(['ordre' => 3]),
                'wrong_type' => DB::table('accounts')->where('id', $lines[0]->account_id)->update(['type_compte' => 'Passif']),
                'negative' => DB::table('entry_lines')->where('id', $lines[0]->id)->update(['debit_centimes' => -1]),
                'both_sides' => DB::table('entry_lines')->where('id', $lines[0]->id)->update(['credit_centimes' => 1]),
            };
            $current = $this->getJson('/api/ecritures/'.$draft['id'])->assertOk()->json();
            $this->validate($current)->assertUnprocessable();
            $this->assertNull(DB::table('entries')->where('id', $draft['id'])->value('numero_ecriture'));
            $this->assertNull(DB::table('entries')->where('id', $draft['id'])->value('validated_at'));
            if ($case === 'wrong_type') {
                DB::table('accounts')->where('id', $lines[0]->account_id)->update(['type_compte' => 'Actif']);
            }
        }
    }

    public function test_missing_or_blank_document_data_and_invalid_description_are_rejected(): void
    {
        $draft = $this->draft();
        $this->validate($draft)->assertUnprocessable()->assertJsonValidationErrors(['referencePiece', 'datePiece'])
            ->assertJsonPath('errors.referencePiece.0', 'Le champ référence de pièce est requis.')
            ->assertJsonPath('errors.datePiece.0', 'Le champ date de pièce est requis.')
            ->assertJsonPath('message', 'Le champ référence de pièce est requis. (et 1 autre erreur)');
        $completed = $this->complete($draft);
        $this->withHeaders($this->etag($completed))->putJson('/api/ecritures/'.$completed['id'], [
            ...$this->payload(), 'referencePiece' => '   ', 'datePiece' => '2026-12-01',
        ])->assertUnprocessable();
        $this->withHeaders($this->etag($completed))->putJson('/api/ecritures/'.$completed['id'], [
            ...$this->payload(), 'referencePiece' => 'DOC-1', 'datePiece' => '2026-02-30',
        ])->assertUnprocessable();
        foreach ([
            ['reference_piece' => null],
            ['date_piece' => null],
            ['libelle_ecriture' => '   '],
        ] as $change) {
            DB::table('entries')->where('id', $completed['id'])->update($change);
            $current = $this->getJson('/api/ecritures/'.$completed['id'])->json();
            $this->validate($current)->assertUnprocessable();
            $this->assertNull(DB::table('entries')->where('id', $completed['id'])->value('numero_ecriture'));
            DB::table('entries')->where('id', $completed['id'])->update([
                'reference_piece' => 'DOC-1', 'date_piece' => '2026-12-01',
                'libelle_ecriture' => 'Synthetic entry',
            ]);
        }
        if (DB::getDriverName() === 'sqlite') {
            foreach ([
                ['reference_piece' => '   '],
                ['reference_piece' => str_repeat('x', 256)],
                ['date_piece' => '2026-02-30'],
                ['date_ecriture' => '2026-02-30'],
            ] as $change) {
                DB::table('entries')->where('id', $completed['id'])->update($change);
                $current = $this->getJson('/api/ecritures/'.$completed['id'])->json();
                $this->validate($current)->assertUnprocessable();
                DB::table('entries')->where('id', $completed['id'])->update([
                    'reference_piece' => 'DOC-1', 'date_piece' => '2026-12-01',
                    'date_ecriture' => '2026-12-01',
                ]);
            }
        }
    }

    public function test_cumulative_limit_is_exact_and_ignores_drafts_and_other_owners(): void
    {
        $max = AccountingRules::MAX;
        $unusedDraft = $this->complete($this->draft(amount: $max));
        $nearlyFull = $this->complete($this->draft(amount: $max - 1, date: '2025-01-01'), date: '2025-01-01', reference: 'MAX-1');
        $one = $this->complete($this->draft('BQ', 1, '2027-01-01'), 'BQ', date: '2027-01-01', reference: 'ONE');
        $overflow = $this->complete($this->draft(amount: 1, date: '2028-01-01'), date: '2028-01-01', reference: 'OVER');
        $this->validate($nearlyFull)->assertOk();
        $this->validate($one)->assertOk();
        $this->validate($overflow)->assertUnprocessable()->assertJsonValidationErrors('capacite');
        $this->assertNull(DB::table('entries')->where('id', $overflow['id'])->value('numero_ecriture'));
        $this->assertNull(DB::table('entries')->where('id', $unusedDraft['id'])->value('validated_at'));
        $this->assertSame((string) $max, (string) DB::table('entry_lines as l')
            ->join('entries as e', 'e.id', '=', 'l.entry_id')
            ->where('e.user_id', $this->owner->id)->whereNotNull('e.validated_at')
            ->where('l.debit_centimes', '>', 0)->sum('l.debit_centimes'));
    }

    public function test_number_capacity_and_unknown_legacy_creation_time(): void
    {
        $first = $this->complete($this->draft());
        DB::table('entries')->where('id', $first['id'])->update(['created_at' => null]);
        $first = $this->getJson('/api/ecritures/'.$first['id'])->json();
        $saved = $this->validate($first)->assertOk()->json();
        $this->assertNull($saved['createdAt']);
        $this->assertNull(DB::table('entries')->where('id', $saved['id'])->value('created_at'));
        DB::table('entries')->where('id', $saved['id'])->update(['numero_ecriture' => AccountingRules::MAX]);
        $next = $this->complete($this->draft(), reference: 'NEXT');
        $this->validate($next)->assertUnprocessable()->assertJsonValidationErrors('numeroEcriture');
        $this->assertNull(DB::table('entries')->where('id', $next['id'])->value('numero_ecriture'));
    }

    public function test_other_owners_history_does_not_consume_this_owners_capacity(): void
    {
        $other = User::factory()->create();
        InitialLedger::seed($other);
        Sanctum::actingAs($other);
        $accounts = Account::where('user_id', $other->id)->pluck('id', 'numero_compte')
            ->map(fn ($id) => (string) $id)->all();
        $journal = (string) Journal::where('user_id', $other->id)->where('code_journal', 'VE')->value('id');
        $full = $this->postJson('/api/ecritures', [
            'journalId' => $journal, 'dateEcriture' => '2020-01-01',
            'libelleEcriture' => 'Other owner full capacity',
            'referencePiece' => 'OTHER-FULL', 'datePiece' => '2020-01-01',
            'lignes' => [
                ['compteId' => $accounts['3421'], 'debitCentimes' => AccountingRules::MAX, 'creditCentimes' => 0],
                ['compteId' => $accounts['7111'], 'debitCentimes' => 0, 'creditCentimes' => AccountingRules::MAX],
            ],
        ])->assertCreated()->json();
        $this->validate($full)->assertOk();

        Sanctum::actingAs($this->owner);
        $own = $this->complete($this->draft(amount: 1), reference: 'OWN');
        $this->assertSame(1, $this->validate($own)->assertOk()->json('numeroEcriture'));
    }

    public function test_already_invalid_validated_history_is_identified(): void
    {
        $first = $this->complete($this->draft(amount: AccountingRules::MAX), reference: 'FULL');
        $this->validate($first)->assertOk();
        $invalidHistory = $this->complete($this->draft(amount: 1), reference: 'SYNTHETIC-HISTORY');
        DB::table('entries')->where('id', $invalidHistory['id'])->update([
            'numero_ecriture' => 2, 'validated_at' => '2026-12-01 12:00:00',
        ]);
        $candidate = $this->complete($this->draft(amount: 1), reference: 'CANDIDATE');
        $this->validate($candidate)->assertUnprocessable()->assertJsonValidationErrors('capacite');
        $this->assertNull(DB::table('entries')->where('id', $candidate['id'])->value('validated_at'));
    }
}
