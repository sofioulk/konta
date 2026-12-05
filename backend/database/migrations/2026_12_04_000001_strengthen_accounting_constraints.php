<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    private const MAX_CENTS = 9007199254740991;

    public function up(): void
    {
        $this->assertExistingRowsAreValid();

        Schema::table('journals', function (Blueprint $table) {
            $table->unique(['user_id', 'id'], 'journals_user_id_id_unique');
        });
        Schema::table('accounts', function (Blueprint $table) {
            $table->unique(['user_id', 'id'], 'accounts_user_id_id_unique');
        });
        Schema::table('entries', function (Blueprint $table) {
            $table->unique(['user_id', 'id'], 'entries_user_id_id_unique');
        });

        Schema::table('entry_lines', function (Blueprint $table) {
            $table->foreignId('user_id')->nullable()->after('entry_id');
        });
        DB::table('entry_lines')->update([
            'user_id' => DB::raw('(SELECT user_id FROM entries WHERE entries.id = entry_lines.entry_id)'),
        ]);
        Schema::table('entry_lines', function (Blueprint $table) {
            $table->foreignId('user_id')->nullable(false)->change();
        });

        Schema::table('entries', function (Blueprint $table) {
            $table->foreign(['user_id', 'journal_id'], 'entries_journal_owner_fk')
                ->references(['user_id', 'id'])->on('journals');
        });
        Schema::table('entry_lines', function (Blueprint $table) {
            $table->foreign(['user_id', 'entry_id'], 'lines_entry_owner_fk')
                ->references(['user_id', 'id'])->on('entries')->cascadeOnDelete();
            $table->foreign(['user_id', 'account_id'], 'lines_account_owner_fk')
                ->references(['user_id', 'id'])->on('accounts');
        });

        if (DB::getDriverName() === 'mysql') {
            DB::statement("ALTER TABLE entries ADD CONSTRAINT entries_date_range_chk CHECK (date_ecriture BETWEEN '1900-01-01' AND '2099-12-31')");
            DB::statement('ALTER TABLE entry_lines ADD CONSTRAINT lines_amounts_chk CHECK ('
                .'debit_centimes BETWEEN 0 AND '.self::MAX_CENTS
                .' AND credit_centimes BETWEEN 0 AND '.self::MAX_CENTS
                .' AND ((debit_centimes > 0 AND credit_centimes = 0)'
                .' OR (credit_centimes > 0 AND debit_centimes = 0))'
                .' AND ordre > 0)');
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'mysql') {
            DB::statement('ALTER TABLE entry_lines DROP CHECK lines_amounts_chk');
            DB::statement('ALTER TABLE entries DROP CHECK entries_date_range_chk');
        }

        Schema::table('entry_lines', function (Blueprint $table) {
            $table->dropForeign('lines_account_owner_fk');
            $table->dropForeign('lines_entry_owner_fk');
        });
        Schema::table('entries', function (Blueprint $table) {
            $table->dropForeign('entries_journal_owner_fk');
        });
        if (DB::getDriverName() === 'mysql') {
            Schema::table('entry_lines', function (Blueprint $table) {
                $table->dropIndex('lines_account_owner_fk');
                $table->dropIndex('lines_entry_owner_fk');
            });
            Schema::table('entries', function (Blueprint $table) {
                $table->dropIndex('entries_journal_owner_fk');
            });
        }
        Schema::table('entry_lines', function (Blueprint $table) {
            $table->dropColumn('user_id');
        });
        Schema::table('entries', function (Blueprint $table) {
            $table->dropUnique('entries_user_id_id_unique');
        });
        Schema::table('accounts', function (Blueprint $table) {
            $table->dropUnique('accounts_user_id_id_unique');
        });
        Schema::table('journals', function (Blueprint $table) {
            $table->dropUnique('journals_user_id_id_unique');
        });
    }

    private function assertExistingRowsAreValid(): void
    {
        $foreignJournal = DB::table('entries as e')
            ->join('journals as j', 'j.id', '=', 'e.journal_id')
            ->whereColumn('e.user_id', '!=', 'j.user_id')->exists();
        $foreignAccount = DB::table('entry_lines as l')
            ->join('entries as e', 'e.id', '=', 'l.entry_id')
            ->join('accounts as a', 'a.id', '=', 'l.account_id')
            ->whereColumn('e.user_id', '!=', 'a.user_id')->exists();
        $invalidLine = DB::table('entry_lines')
            ->whereRaw('debit_centimes < 0 OR credit_centimes < 0 OR debit_centimes > ? OR credit_centimes > ? OR ordre < 1 OR NOT ((debit_centimes > 0 AND credit_centimes = 0) OR (credit_centimes > 0 AND debit_centimes = 0))', [self::MAX_CENTS, self::MAX_CENTS])
            ->exists();
        $invalidDate = DB::table('entries')
            ->where('date_ecriture', '<', '1900-01-01')
            ->orWhere('date_ecriture', '>', '2099-12-31')
            ->exists();

        if ($foreignJournal || $foreignAccount || $invalidLine || $invalidDate) {
            throw new RuntimeException('Existing accounting rows violate the new ownership, amount, or date constraints. Review them before migrating.');
        }
    }
};
