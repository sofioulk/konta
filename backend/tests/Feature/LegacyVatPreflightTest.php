<?php

namespace Tests\Feature;

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class LegacyVatPreflightTest extends TestCase
{
    public function test_extreme_legacy_vat_value_fails_before_entry_ddl(): void
    {
        if (DB::getDriverName() !== 'sqlite' || DB::getDatabaseName() !== ':memory:') {
            $this->markTestSkipped('This pre-DDL rehearsal requires a disposable in-memory SQLite database.');
        }
        DB::statement('CREATE TABLE users (id INTEGER PRIMARY KEY)');
        DB::statement('CREATE TABLE accounts (id INTEGER PRIMARY KEY, user_id INTEGER, numero_compte TEXT, type_compte TEXT)');
        DB::statement('CREATE TABLE journals (id INTEGER PRIMARY KEY, user_id INTEGER)');
        DB::statement('CREATE TABLE entries (id INTEGER PRIMARY KEY, user_id INTEGER, journal_id INTEGER, date_ecriture TEXT, reference TEXT, libelle_ecriture TEXT)');
        DB::statement('CREATE TABLE entry_lines (id INTEGER PRIMARY KEY, entry_id INTEGER, user_id INTEGER, account_id INTEGER, debit_centimes INTEGER, credit_centimes INTEGER, ordre INTEGER)');
        DB::statement('CREATE TABLE vat_snapshots (id INTEGER PRIMARY KEY, user_id INTEGER, periode_debut TEXT, periode_fin TEXT, tva_collectee_centimes INTEGER, tva_deductible_centimes INTEGER, montant_net_centimes INTEGER)');
        DB::table('users')->insert(['id' => 1]);
        DB::table('vat_snapshots')->insert([
            'id' => 1, 'user_id' => 1, 'periode_debut' => '2026-01-01', 'periode_fin' => '2026-01-31',
            'tva_collectee_centimes' => '-9223372036854775808',
            'tva_deductible_centimes' => 0, 'montant_net_centimes' => 0,
        ]);
        $before = Schema::getColumnListing('entries');
        $migration = require database_path('migrations/2026_12_06_000002_add_entry_lifecycle_fields.php');

        try {
            $migration->up();
            $this->fail('Extreme signed VAT amount must be refused.');
        } catch (QueryException $exception) {
            $this->assertStringContainsString('integer overflow', $exception->getMessage());
        }

        $this->assertSame($before, Schema::getColumnListing('entries'));
        $this->assertTrue(Schema::hasColumn('entries', 'reference'));
        $this->assertFalse(Schema::hasColumn('entries', 'reference_piece'));
    }
}
