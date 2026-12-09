<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    private const MAX = 9007199254740991;

    public function up(): void
    {
        Schema::table('entries', function (Blueprint $table) {
            $table->unique(['journal_id', 'numero_ecriture'], 'entries_journal_number_unique');
            $table->unique('contrepassation_de_id', 'entries_reversal_unique');
            $table->foreign(['user_id', 'contrepassation_de_id'], 'entries_reversal_owner_fk')
                ->references(['user_id', 'id'])->on('entries')->restrictOnDelete();
        });
        Schema::table('entry_lines', fn (Blueprint $table) => $table->unique(['entry_id', 'ordre'], 'lines_entry_order_unique'));

        if (DB::getDriverName() === 'mysql') {
            foreach (['accounts', 'journals', 'entries', 'vat_snapshots'] as $name) {
                Schema::table($name, function (Blueprint $table) use ($name) {
                    $table->dropForeign($name.'_user_id_foreign');
                    $table->foreign('user_id', $name.'_user_id_foreign')->references('id')->on('users')->restrictOnDelete();
                });
            }
            DB::statement("ALTER TABLE entries ADD CONSTRAINT entries_lifecycle_chk CHECK ("
                ."(reference_piece IS NULL OR CHAR_LENGTH(TRIM(reference_piece)) > 0)"
                ." AND (date_piece IS NULL OR date_piece BETWEEN '1900-01-01' AND '2099-12-31')"
                .' AND ((validated_at IS NULL AND numero_ecriture IS NULL)'
                .' OR (validated_at IS NOT NULL AND numero_ecriture IS NOT NULL'
                .' AND numero_ecriture BETWEEN 1 AND '.self::MAX
                .' AND reference_piece IS NOT NULL AND CHAR_LENGTH(TRIM(reference_piece)) > 0'
                ." AND date_piece IS NOT NULL AND date_piece BETWEEN '1900-01-01' AND '2099-12-31')))");
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'mysql') {
            DB::statement('ALTER TABLE entries DROP CHECK entries_lifecycle_chk');
            foreach (['vat_snapshots', 'entries', 'journals', 'accounts'] as $name) {
                Schema::table($name, function (Blueprint $table) use ($name) {
                    $table->dropForeign($name.'_user_id_foreign');
                    $table->foreign('user_id', $name.'_user_id_foreign')->references('id')->on('users')->cascadeOnDelete();
                });
            }
        }
        Schema::table('entry_lines', fn (Blueprint $table) => $table->dropUnique('lines_entry_order_unique'));
        Schema::table('entries', function (Blueprint $table) {
            $table->dropForeign('entries_reversal_owner_fk');
            $table->dropUnique('entries_reversal_unique');
            $table->dropUnique('entries_journal_number_unique');
        });
    }
};
