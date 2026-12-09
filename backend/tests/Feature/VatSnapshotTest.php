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

class VatSnapshotTest extends TestCase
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
        $this->refreshIds();
    }

    private function refreshIds(): void
    {
        $this->accounts = Account::where('user_id', $this->owner->id)->pluck('id', 'numero_compte')
            ->map(fn ($id) => (string) $id)->all();
        $this->journals = Journal::where('user_id', $this->owner->id)->pluck('id', 'code_journal')
            ->map(fn ($id) => (string) $id)->all();
    }

    private function period(string $month = '2026-12', int $a = 0, int $b = 0): array
    {
        $start = $month.'-01';
        return ['periodeDebut' => $start,
            'periodeFin' => date('Y-m-t', strtotime($start)),
            'tvaFactureeAttendueCentimes' => $a,
            'tvaRecuperableAttendueCentimes' => $b];
    }

    private function draft(string $date, string $journal, array $movements, string $reference = 'REF'): array
    {
        return $this->postJson('/api/ecritures', [
            'journalId' => $this->journals[$journal], 'dateEcriture' => $date,
            'datePiece' => $date, 'referencePiece' => $reference,
            'libelleEcriture' => 'Synthetic accounting movement',
            'lignes' => array_map(fn ($line) => [
                'compteId' => $this->accounts[$line[0]],
                'debitCentimes' => $line[1], 'creditCentimes' => $line[2],
            ], $movements),
        ])->assertCreated()->json();
    }

    private function validate(array $entry): array
    {
        return $this->withHeaders(['If-Match' => '"'.$entry['revision'].'"'])
            ->postJson('/api/ecritures/'.$entry['id'].'/valider')->assertOk()->json();
    }

    private function snapshot(array $period): array
    {
        return $this->postJson('/api/declarations-tva', $period)->assertCreated()->json();
    }

    private function sale(string $date = '2026-12-01', int $amount = 20000): array
    {
        return $this->draft($date, 'VE', [
            ['3421', $amount + 100000, 0], ['7111', 0, 100000], ['4455', 0, $amount],
        ], 'SALE');
    }

    public function test_month_dates_and_exact_expected_json_integers(): void
    {
        foreach (['2026-12', '2027-02', '2028-02', '1900-01', '2099-12'] as $month) {
            $saved = $this->snapshot($this->period($month));
            $this->assertSame(0, $saved['montantNetCentimes']);
            $this->assertSame($this->period($month)['periodeFin'], $saved['periodeFin']);
        }
        foreach ([
            ['periodeDebut' => '2026-12-02'], ['periodeFin' => '2026-12-30'],
            ['periodeFin' => '2027-01-31'], ['periodeDebut' => '2027-01-01', 'periodeFin' => '2026-12-31'],
            ['periodeDebut' => '2027-02-29'], ['periodeFin' => '2028-02-28', 'periodeDebut' => '2028-02-01'],
            ['periodeDebut' => '1899-12-01'], ['periodeFin' => '2100-01-31'],
            ['periodeDebut' => null], ['periodeFin' => []], ['periodeDebut' => true],
            ['periodeDebut' => 20261201], ['periodeFin' => '2026-12-31T00:00:00'],
            ['periodeFin' => '2026-12-1'],
            ['tvaFactureeAttendueCentimes' => null], ['tvaRecuperableAttendueCentimes' => 0.5],
            ['tvaFactureeAttendueCentimes' => '0'], ['tvaRecuperableAttendueCentimes' => true],
            ['tvaFactureeAttendueCentimes' => AccountingRules::MAX + 1],
            ['tvaRecuperableAttendueCentimes' => -AccountingRules::MAX - 1],
            ['id' => '10'], ['utilisateurId' => '999'], ['dateGeneration' => '2020-01-01'],
            ['montantNetCentimes' => 0], ['status' => 'validated'],
        ] as $change) {
            $response = $this->postJson('/api/declarations-tva', [...$this->period(), ...$change])->assertUnprocessable();
            if (array_key_exists('tvaFactureeAttendueCentimes', $change)) {
                $response->assertJsonPath('errors.tvaFactureeAttendueCentimes.0',
                    'Le montant attendu doit être un entier JSON signé exact dans la limite monétaire autorisée.');
            }
        }
        foreach (['tvaFactureeAttendueCentimes', 'tvaRecuperableAttendueCentimes', 'periodeDebut', 'periodeFin'] as $missing) {
            $payload = $this->period();
            unset($payload[$missing]);
            $this->postJson('/api/declarations-tva', $payload)->assertUnprocessable()->assertJsonValidationErrors($missing);
        }
        $this->postJson('/api/declarations-tva?'.http_build_query($this->period()), [])
            ->assertUnprocessable()->assertJsonValidationErrors(array_keys($this->period()))
            ->assertJsonPath('errors.periodeDebut.0', 'Le champ début de période est requis.');
        $this->post('/api/declarations-tva', $this->period(), ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors(array_keys($this->period()));
        $this->assertSame(5, DB::table('vat_snapshots')->where('user_id', $this->owner->id)->count());
    }

    public function test_future_ancestor_is_checked_but_excluded_from_monthly_movements_with_exact_large_ids(): void
    {
        $futureId = '9007199254740993';
        DB::table('entries')->insert([
            'id' => $futureId, 'user_id' => $this->owner->id, 'journal_id' => $this->journals['VE'],
            'date_ecriture' => '2027-01-05', 'date_piece' => '2027-01-05',
            'libelle_ecriture' => 'Synthetic future sale', 'reference_piece' => 'FUTURE',
            'numero_ecriture' => 1, 'validated_at' => now(),
        ]);
        foreach ([['3421', 120000, 0], ['7111', 0, 100000], ['4455', 0, 20000]] as $index => [$number, $debit, $credit]) {
            DB::table('entry_lines')->insert([
                'entry_id' => $futureId, 'user_id' => $this->owner->id, 'account_id' => $this->accounts[$number],
                'debit_centimes' => $debit, 'credit_centimes' => $credit, 'ordre' => $index + 1,
            ]);
        }
        $reverse = $this->postJson('/api/ecritures/'.$futureId.'/contrepasser', [
            'dateEcriture' => '2026-12-10', 'datePiece' => '2026-12-10',
            'referencePiece' => 'EARLIER-REVERSAL', 'libelleEcriture' => 'Synthetic earlier reversal',
        ])->assertCreated()->assertJsonPath('contrepassationDeId', $futureId)->json();
        $this->validate($reverse);
        $this->snapshot($this->period('2026-12', -20000, 0));

        DB::table('entry_lines')->where('entry_id', $futureId)->where('ordre', 1)->update(['debit_centimes' => 119999]);
        $this->postJson('/api/declarations-tva', $this->period('2026-12', -20000, 0))->assertUnprocessable();
        $this->assertDatabaseCount('vat_snapshots', 1);
        $this->assertDatabaseHas('entry_lines', ['entry_id' => $futureId, 'ordre' => 1, 'debit_centimes' => 119999]);
    }

    public function test_families_labels_signed_components_and_drafts(): void
    {
        foreach (['4455001', '3455999', '4456', '3456'] as $number) {
            $this->postJson('/api/comptes', ['numeroCompte' => $number, 'libelleCompte' => 'Arbitrary label'])
                ->assertCreated();
        }
        $this->refreshIds();
        $movements = [
            ['4455001', 0, 300], ['3455999', 100, 0], ['4456', 200, 0],
            ['3456', 0, 100], ['3421', 100, 0],
        ];
        $draft = $this->draft('2026-12-01', 'OD', $movements);
        $this->snapshot($this->period());
        $this->validate($draft);
        $this->postJson('/api/declarations-tva', $this->period())->assertStatus(409)
            ->assertJsonPath('code', 'TVA_PREVIEW_CHANGED')
            ->assertJsonPath('tvaCollecteeCentimes', 300)
            ->assertJsonPath('tvaDeductibleCentimes', 100)
            ->assertJsonPath('montantNetCentimes', 200);
        $this->snapshot($this->period('2026-12', 300, 100));
        $this->assertSame(2, DB::table('vat_snapshots')->count());
    }

    public function test_component_conflicts_even_with_equal_net_and_explicit_retry(): void
    {
        $this->validate($this->draft('2026-12-01', 'VE', [
            ['3421', 30000, 0], ['4455', 0, 30000],
            ['3455', 22000, 0], ['4411', 0, 22000],
        ]));
        foreach ([[20000, 12000], [20000, 22000], [30000, 12000]] as [$a, $b]) {
            $this->postJson('/api/declarations-tva', $this->period('2026-12', $a, $b))
                ->assertStatus(409)->assertJsonPath('code', 'TVA_PREVIEW_CHANGED')
                ->assertJsonPath('tvaCollecteeCentimes', 30000)
                ->assertJsonPath('tvaDeductibleCentimes', 22000)
                ->assertJsonPath('montantNetCentimes', 8000);
        }
        $this->assertSame(0, DB::table('vat_snapshots')->count());
        $this->snapshot($this->period('2026-12', 30000, 22000));
    }

    public function test_reference_dataset_and_reversal_months_keep_old_snapshots(): void
    {
        $this->validate($this->draft('2026-11-01', 'OD', [
            ['5141', 200000, 0], ['5161', 50000, 0], ['1117', 0, 250000],
        ], 'OPENING'));
        $this->validate($this->draft('2026-11-30', 'AC', [
            ['6111', 60000, 0], ['3455', 12000, 0], ['4411', 0, 72000],
        ], 'PURCHASE'));
        $sale = $this->draft('2026-12-01', 'VE', [
            ['3421', 120000, 0], ['7111', 0, 100000], ['4455', 0, 20000],
        ], 'SALE');
        $this->validate($this->draft('2026-12-05', 'BQ', [['5141', 120000, 0], ['3421', 0, 120000]], 'BANK1'));
        $this->validate($this->draft('2026-12-10', 'BQ', [['4411', 72000, 0], ['5141', 0, 72000]], 'BANK2'));
        $this->validate($this->draft('2026-12-15', 'BQ', [['5141', 10000, 0], ['5161', 0, 10000]], 'BANK3'));
        $november = $this->snapshot($this->period('2026-11', 0, 12000));
        $this->assertSame(-12000, $november['montantNetCentimes']);
        $draftDecember = $this->snapshot($this->period());
        $this->validate($sale);
        $december = $this->snapshot($this->period('2026-12', 20000, 0));
        $this->assertSame(20000, $december['montantNetCentimes']);
        $january = $this->snapshot($this->period('2027-01'));
        $this->assertSame(0, $january['montantNetCentimes']);
        $reverse = $this->postJson('/api/ecritures/'.$sale['id'].'/contrepasser', [
            'dateEcriture' => '2027-01-04', 'datePiece' => '2027-01-04',
            'referencePiece' => 'REV-SALE', 'libelleEcriture' => 'Inverse sale',
        ])->assertCreated()->json();
        $this->snapshot($this->period('2027-01'));
        $this->validate($reverse);
        $this->snapshot($this->period('2026-12', 20000, 0));
        $after = $this->snapshot($this->period('2027-01', -20000, 0));
        $this->assertSame(-20000, $after['montantNetCentimes']);
        $history = $this->getJson('/api/declarations-tva')->assertOk()->json();
        $this->assertCount(7, $history);
        foreach ([$november, $draftDecember, $december, $january] as $old) {
            $this->assertContains($old, $history);
        }
    }

    public function test_missing_root_and_corrupt_ordinary_history_are_rejected(): void
    {
        DB::table('accounts')->where('id', $this->accounts['4455'])->delete();
        $this->postJson('/api/declarations-tva', $this->period())->assertUnprocessable()
            ->assertJsonValidationErrors('comptesTva');
        InitialLedger::seed($this->owner);
        $this->refreshIds();
        DB::table('accounts')->where('id', $this->accounts['3455'])->delete();
        $this->postJson('/api/declarations-tva', $this->period())->assertUnprocessable()
            ->assertJsonValidationErrors('comptesTva');
        InitialLedger::seed($this->owner);
        $this->refreshIds();
        $entry = $this->validate($this->draft('2026-11-30', 'OD', [
            ['5141', 100, 0], ['1117', 0, 100],
        ]));
        DB::table('entry_lines')->where('entry_id', $entry['id'])->where('ordre', 1)->update(['debit_centimes' => 99]);
        $this->postJson('/api/declarations-tva', $this->period())->assertUnprocessable();
        $this->assertSame(0, DB::table('vat_snapshots')->count());
    }

    public function test_inconsistent_account_classification_blocks_tva_generation(): void
    {
        $this->validate($this->draft('2026-12-01', 'OD', [
            ['5141', 100, 0], ['1117', 0, 100],
        ]));
        DB::table('accounts')->where('id', $this->accounts['5141'])->update(['type_compte' => 'Passif']);
        $response = $this->postJson('/api/declarations-tva', $this->period())->assertUnprocessable()
            ->assertJsonValidationErrors('lignes.0.compteId');
        $this->assertSame('Le type enregistré d’un compte comptable ne correspond pas à son numéro.',
            $response->json('errors')['lignes.0.compteId'][0]);
        $this->assertDatabaseHas('accounts', ['id' => $this->accounts['5141'], 'type_compte' => 'Passif']);

        DB::table('accounts')->where('id', $this->accounts['5141'])->update(['type_compte' => 'Trésorerie']);
        DB::table('accounts')->where('id', $this->accounts['3455'])->update(['type_compte' => 'Passif']);
        $this->postJson('/api/declarations-tva', $this->period())->assertUnprocessable()
            ->assertJsonValidationErrors('comptesTva');
        $this->assertDatabaseHas('accounts', ['id' => $this->accounts['3455'], 'type_compte' => 'Passif']);
        $this->assertSame(0, DB::table('vat_snapshots')->count());
    }

    public function test_signed_movements_and_inclusive_month_boundaries(): void
    {
        $this->validate($this->draft('2026-12-01', 'OD', [
            ['4455', 200, 0], ['3455', 0, 100], ['5141', 0, 100],
        ], 'NEGATIVE'));
        $this->validate($this->draft('2026-12-31', 'OD', [
            ['3455', 300, 0], ['4411', 0, 300],
        ], 'LAST-DAY'));
        $this->postJson('/api/declarations-tva', $this->period('2026-12', -200, 200))
            ->assertCreated()->assertJsonPath('montantNetCentimes', -400);
        $this->snapshot($this->period('2027-01'));
    }

    public function test_safe_limit_and_corrupt_historical_capacity(): void
    {
        $this->validate($this->draft('2026-12-01', 'VE', [
            ['3421', AccountingRules::MAX, 0], ['4455', 0, AccountingRules::MAX],
        ], 'MAX'));
        $this->postJson('/api/declarations-tva', $this->period('2026-12', AccountingRules::MAX, 0))
            ->assertCreated()->assertJsonPath('montantNetCentimes', AccountingRules::MAX);

        $other = User::factory()->create();
        InitialLedger::seed($other);
        Sanctum::actingAs($other);
        $accounts = Account::where('user_id', $other->id)->pluck('id', 'numero_compte');
        $journal = Journal::where('user_id', $other->id)->where('code_journal', 'OD')->value('id');
        $validated = [];
        foreach (['2026-11-01', '2026-11-02'] as $date) {
            $entry = $this->postJson('/api/ecritures', [
                'journalId' => (string) $journal, 'dateEcriture' => $date, 'datePiece' => $date,
                'referencePiece' => 'CAPACITY', 'libelleEcriture' => 'Capacity fixture',
                'lignes' => [
                    ['compteId' => (string) $accounts['5141'], 'debitCentimes' => 100, 'creditCentimes' => 0],
                    ['compteId' => (string) $accounts['1117'], 'debitCentimes' => 0, 'creditCentimes' => 100],
                ],
            ])->assertCreated()->json();
            $this->validate($entry);
            $validated[] = $entry['id'];
        }
        foreach ($validated as $id) {
            DB::table('entry_lines')->where('entry_id', $id)->where('ordre', 1)
                ->update(['debit_centimes' => AccountingRules::MAX]);
            DB::table('entry_lines')->where('entry_id', $id)->where('ordre', 2)
                ->update(['credit_centimes' => AccountingRules::MAX]);
        }
        $this->postJson('/api/declarations-tva', $this->period('2026-12'))
            ->assertUnprocessable()->assertJsonValidationErrors('capacite');
        $this->assertSame(0, DB::table('vat_snapshots')->where('user_id', $other->id)->count());
    }

    public function test_other_owners_entries_and_snapshots_are_excluded(): void
    {
        $other = User::factory()->create();
        InitialLedger::seed($other);
        Sanctum::actingAs($other);
        $theirAccounts = Account::where('user_id', $other->id)->pluck('id', 'numero_compte');
        $theirJournal = Journal::where('user_id', $other->id)->where('code_journal', 'VE')->value('id');
        $entry = $this->postJson('/api/ecritures', [
            'journalId' => (string) $theirJournal, 'dateEcriture' => '2026-12-01',
            'datePiece' => '2026-12-01', 'referencePiece' => 'OTHER', 'libelleEcriture' => 'Other owner',
            'lignes' => [
                ['compteId' => (string) $theirAccounts['3421'], 'debitCentimes' => 200, 'creditCentimes' => 0],
                ['compteId' => (string) $theirAccounts['4455'], 'debitCentimes' => 0, 'creditCentimes' => 200],
            ],
        ])->assertCreated()->json();
        $this->validate($entry);
        $this->snapshot($this->period('2026-12', 200, 0));
        Sanctum::actingAs($this->owner);
        $this->assertSame([], $this->getJson('/api/declarations-tva')->assertOk()->json());
        $own = $this->snapshot($this->period());
        $this->assertSame(0, $own['tvaCollecteeCentimes']);
        $this->assertCount(1, $this->getJson('/api/declarations-tva')->assertOk()->json());
    }

    public function test_guests_cannot_read_or_generate_snapshots(): void
    {
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/declarations-tva')->assertUnauthorized();
        $this->postJson('/api/declarations-tva', $this->period())->assertUnauthorized();
    }

    public function test_ownership_historical_multimonth_and_public_routes(): void
    {
        $other = User::factory()->create();
        InitialLedger::seed($other);
        $this->snapshot($this->period());
        DB::table('vat_snapshots')->insert([
            'user_id' => $this->owner->id, 'periode_debut' => '2025-11-01', 'periode_fin' => '2026-02-28',
            'tva_collectee_centimes' => -50, 'tva_deductible_centimes' => 20,
            'montant_net_centimes' => -70, 'date_generation' => '2026-03-01 12:00:00',
        ]);
        $history = $this->getJson('/api/declarations-tva')->assertOk()->json();
        $this->assertCount(2, $history);
        $old = collect($history)->firstWhere('periodeDebut', '2025-11-01');
        $this->assertSame((string) $this->owner->id, $old['utilisateurId']);
        $this->assertSame(-70, $old['montantNetCentimes']);
        $this->assertIsString($old['id']);
        $this->putJson('/api/declarations-tva/'.$old['id'], [])->assertStatus(404);
        $this->deleteJson('/api/declarations-tva/'.$old['id'])->assertStatus(404);
        Sanctum::actingAs($other);
        $this->assertSame([], $this->getJson('/api/declarations-tva')->assertOk()->json());
        $this->snapshot($this->period());
        $this->assertSame(2, DB::table('vat_snapshots')->where('user_id', $this->owner->id)->count());
    }
}
