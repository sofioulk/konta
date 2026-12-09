<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class VatSnapshotConstraintsTest extends TestCase
{
    use RefreshDatabase;

    private const MAX = 9007199254740991;

    private function row(int $userId, array $changes = []): array
    {
        return [
            'user_id' => $userId,
            'periode_debut' => '2026-01-01',
            'periode_fin' => '2026-01-31',
            'tva_collectee_centimes' => 20000,
            'tva_deductible_centimes' => 5000,
            'montant_net_centimes' => 15000,
            'date_generation' => '2026-02-01 00:00:00',
            ...$changes,
        ];
    }

    private function assertRejected(int $userId, array $changes, string $constraint, int $mysqlCode = 3819): void
    {
        $before = DB::table('vat_snapshots')->count();
        try {
            DB::table('vat_snapshots')->insert($this->row($userId, $changes));
            $this->fail('MySQL accepted a row violating '.$constraint);
        } catch (QueryException $exception) {
            $this->assertSame($mysqlCode, $exception->errorInfo[1] ?? null);
            $this->assertStringContainsString($constraint, $exception->getMessage());
        }
        $this->assertSame($before, DB::table('vat_snapshots')->count());
    }

    public function test_mysql_checks_reject_each_independent_invalid_value(): void
    {
        if (DB::getDriverName() !== 'mysql') {
            $this->markTestSkipped('Named CHECK and FK enforcement is verified on isolated MySQL.');
        }
        $owner = User::factory()->create();
        $m = self::MAX;
        $cases = [
            [['periode_debut' => '2026-02-01'], 'vat_snapshots_period_chk'],
            [['periode_debut' => '1899-12-31'], 'vat_snapshots_dates_chk'],
            [['periode_fin' => '2100-01-01'], 'vat_snapshots_dates_chk'],
            [['tva_collectee_centimes' => $m + 1, 'tva_deductible_centimes' => 1, 'montant_net_centimes' => $m], 'vat_snapshots_amounts_chk'],
            [['tva_collectee_centimes' => -$m - 1, 'tva_deductible_centimes' => -1, 'montant_net_centimes' => -$m], 'vat_snapshots_amounts_chk'],
            [['tva_deductible_centimes' => $m + 1, 'tva_collectee_centimes' => 1, 'montant_net_centimes' => -$m], 'vat_snapshots_amounts_chk'],
            [['tva_deductible_centimes' => -$m - 1, 'tva_collectee_centimes' => -1, 'montant_net_centimes' => $m], 'vat_snapshots_amounts_chk'],
            [['montant_net_centimes' => $m + 1, 'tva_collectee_centimes' => $m, 'tva_deductible_centimes' => -1], 'vat_snapshots_amounts_chk'],
            [['montant_net_centimes' => -$m - 1, 'tva_collectee_centimes' => -$m, 'tva_deductible_centimes' => 1], 'vat_snapshots_amounts_chk'],
            [['montant_net_centimes' => 14999], 'vat_snapshots_net_chk'],
            [['tva_collectee_centimes' => $m, 'tva_deductible_centimes' => -$m, 'montant_net_centimes' => 0], 'vat_snapshots_net_chk'],
        ];
        foreach ($cases as [$changes, $constraint]) {
            $this->assertRejected($owner->id, $changes, $constraint);
        }
        $this->assertRejected(999999999, [], 'vat_snapshots_user_id_foreign', 1452);
        foreach (['periode_debut', 'periode_fin', 'tva_collectee_centimes', 'tva_deductible_centimes', 'montant_net_centimes'] as $field) {
            $this->assertRejected($owner->id, [$field => null], 'cannot be null', 1048);
        }
    }

    public function test_mysql_accepts_signed_boundaries_historical_periods_and_duplicate_snapshots(): void
    {
        if (DB::getDriverName() !== 'mysql') {
            $this->markTestSkipped('Signed BIGINT and named CHECK behavior is verified on isolated MySQL.');
        }
        $owner = User::factory()->create();
        $m = self::MAX;
        $valid = [
            [],
            ['tva_collectee_centimes' => 20000, 'tva_deductible_centimes' => 35000, 'montant_net_centimes' => -15000],
            ['tva_collectee_centimes' => -20000, 'tva_deductible_centimes' => 0, 'montant_net_centimes' => -20000],
            ['tva_collectee_centimes' => 0, 'tva_deductible_centimes' => 0, 'montant_net_centimes' => 0],
            ['tva_collectee_centimes' => $m, 'tva_deductible_centimes' => 0, 'montant_net_centimes' => $m],
            ['tva_collectee_centimes' => -$m, 'tva_deductible_centimes' => 0, 'montant_net_centimes' => -$m],
            ['tva_collectee_centimes' => 0, 'tva_deductible_centimes' => $m, 'montant_net_centimes' => -$m],
            ['tva_collectee_centimes' => 0, 'tva_deductible_centimes' => -$m, 'montant_net_centimes' => $m],
            ['periode_debut' => '1900-01-01', 'periode_fin' => '2099-12-31'],
            ['periode_debut' => '2025-11-01', 'periode_fin' => '2026-02-28'],
            [],
        ];
        foreach ($valid as $changes) {
            DB::table('vat_snapshots')->insert($this->row($owner->id, $changes));
        }
        $this->assertSame(count($valid), DB::table('vat_snapshots')->where('user_id', $owner->id)->count());
        $this->assertSame(2, DB::table('vat_snapshots')->where('user_id', $owner->id)
            ->where('periode_debut', '2026-01-01')->where('periode_fin', '2026-01-31')
            ->where('tva_collectee_centimes', 20000)->where('tva_deductible_centimes', 5000)->count());
        try {
            DB::table('users')->where('id', $owner->id)->delete();
            $this->fail('Owner deletion unexpectedly removed VAT history.');
        } catch (QueryException $exception) {
            $this->assertSame(1451, $exception->errorInfo[1] ?? null);
            $this->assertStringContainsString('vat_snapshots_user_id_foreign', $exception->getMessage());
        }
        $this->assertSame(count($valid), DB::table('vat_snapshots')->where('user_id', $owner->id)->count());
        $this->assertSame(1, DB::table('users')->where('id', $owner->id)->count());
    }

    public function test_sqlite_fresh_sequence_has_ten_migrations_and_existing_columns(): void
    {
        if (DB::getDriverName() !== 'sqlite') {
            $this->markTestSkipped('Fresh in-memory SQLite migration sequence is checked with the SQLite driver.');
        }
        $this->assertSame(10, DB::table('migrations')->count());
        $this->assertTrue(Schema::hasTable('vat_snapshots'));
        foreach (['id', 'user_id', 'periode_debut', 'periode_fin', 'tva_collectee_centimes',
            'tva_deductible_centimes', 'montant_net_centimes', 'date_generation'] as $column) {
            $this->assertTrue(Schema::hasColumn('vat_snapshots', $column));
        }
    }
}
