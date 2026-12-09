<?php

use App\Support\AccountClassification;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    private const MAX = 9007199254740991;

    public function up(): void
    {
        // MySQL DDL commits implicitly. Refuse bad historical data before the first ALTER.
        $this->assertLegacyIntegrity();

        Schema::table('entries', function (Blueprint $table) {
            $table->dropUnique('entries_user_id_reference_unique');
            $table->renameColumn('reference', 'reference_piece');
        });
        Schema::table('entries', function (Blueprint $table) {
            $table->string('reference_piece')->nullable()->change();
            $table->date('date_piece')->nullable();
            $table->unsignedBigInteger('numero_ecriture')->nullable();
            $table->timestamp('validated_at')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unsignedBigInteger('contrepassation_de_id')->nullable();
        });
    }

    public function down(): void
    {
        // A populated post-upgrade table can contain NULL/repeated references. Never silently
        // destroy or invent them in a rollback.
        if (DB::table('entries')->whereNull('reference_piece')->exists()
            || DB::table('entries')->select('user_id', 'reference_piece')->groupBy('user_id', 'reference_piece')->havingRaw('COUNT(*) > 1')->exists()
            || DB::table('entries')->whereNotNull('date_piece')->orWhereNotNull('numero_ecriture')
                ->orWhereNotNull('validated_at')->orWhereNotNull('created_at')
                ->orWhereNotNull('updated_at')->orWhereNotNull('contrepassation_de_id')->exists()) {
            throw new RuntimeException('Cannot restore the old entry schema without losing lifecycle data.');
        }
        Schema::table('entries', function (Blueprint $table) {
            $table->dropColumn(['date_piece', 'numero_ecriture', 'validated_at', 'created_at', 'updated_at', 'contrepassation_de_id']);
            $table->string('reference_piece')->nullable(false)->change();
            $table->renameColumn('reference_piece', 'reference');
        });
        Schema::table('entries', fn (Blueprint $table) => $table->unique(['user_id', 'reference']));
    }

    private function assertLegacyIntegrity(): void
    {
        $queries = [
            'entry ownership, dates and description' => "SELECT e.id FROM entries e LEFT JOIN journals j ON j.id=e.journal_id WHERE j.id IS NULL OR j.user_id<>e.user_id OR e.date_ecriture NOT BETWEEN '1900-01-01' AND '2099-12-31' OR TRIM(e.reference)='' OR TRIM(e.libelle_ecriture)='' LIMIT 1",
            'line ownership and monetary limits' => 'SELECT l.id FROM entry_lines l LEFT JOIN entries e ON e.id=l.entry_id LEFT JOIN accounts a ON a.id=l.account_id WHERE e.id IS NULL OR a.id IS NULL OR l.user_id<>e.user_id OR l.user_id<>a.user_id OR l.debit_centimes NOT BETWEEN 0 AND '.self::MAX.' OR l.credit_centimes NOT BETWEEN 0 AND '.self::MAX.' OR NOT ((l.debit_centimes>0 AND l.credit_centimes=0) OR (l.credit_centimes>0 AND l.debit_centimes=0)) OR l.ordre<1 LIMIT 1',
            'entry balance, distinct accounts or line order' => 'SELECT e.id FROM entries e LEFT JOIN entry_lines l ON l.entry_id=e.id GROUP BY e.id HAVING COUNT(l.id)<2 OR COUNT(DISTINCT l.account_id)<2 OR COALESCE(SUM(l.debit_centimes),0)<>COALESCE(SUM(l.credit_centimes),0) OR COALESCE(SUM(l.debit_centimes),0)<1 OR COALESCE(SUM(l.debit_centimes),0)>'.self::MAX.' OR MIN(l.ordre)<>1 OR MAX(l.ordre)<>COUNT(l.id) OR COUNT(DISTINCT l.ordre)<>COUNT(l.id) LIMIT 1',
            'snapshot integrity' => "SELECT s.id FROM vat_snapshots s LEFT JOIN users u ON u.id=s.user_id WHERE u.id IS NULL OR s.periode_debut>s.periode_fin OR s.periode_debut<'1900-01-01' OR s.periode_fin>'2099-12-31' OR ABS(s.tva_collectee_centimes)>".self::MAX.' OR ABS(s.tva_deductible_centimes)>'.self::MAX.' OR ABS(s.montant_net_centimes)>'.self::MAX.' OR s.montant_net_centimes<>s.tva_collectee_centimes-s.tva_deductible_centimes LIMIT 1',
        ];
        foreach ($queries as $label => $sql) {
            if (DB::selectOne($sql) !== null) {
                throw new RuntimeException('Legacy entry migration refused before DDL: '.$label.'.');
            }
        }
        foreach (DB::table('accounts')->select('numero_compte', 'type_compte')->cursor() as $account) {
            try {
                $expected = AccountClassification::forNumber($account->numero_compte);
            } catch (\InvalidArgumentException) {
                throw new RuntimeException('Legacy entry migration refused before DDL: invalid account number.');
            }
            if ($account->type_compte !== $expected) {
                throw new RuntimeException('Legacy entry migration refused before DDL: account classification mismatch.');
            }
        }
    }
};
