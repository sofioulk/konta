<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    private const MAX = 9007199254740991;

    public function up(): void
    {
        // MySQL DDL commits implicitly: reject incompatible history before ALTER.
        $this->assertExistingRowsAreValid();

        if (DB::getDriverName() !== 'mysql') {
            // SQLite cannot safely ADD CHECK constraints to this existing table.
            return;
        }

        $max = self::MAX;
        $min = -self::MAX;
        // One ALTER makes the four additions atomic as a schema operation.
        DB::statement("ALTER TABLE vat_snapshots
            ADD CONSTRAINT vat_snapshots_dates_chk CHECK (
                periode_debut BETWEEN '1900-01-01' AND '2099-12-31'
                AND periode_fin BETWEEN '1900-01-01' AND '2099-12-31'),
            ADD CONSTRAINT vat_snapshots_period_chk CHECK (periode_debut <= periode_fin),
            ADD CONSTRAINT vat_snapshots_amounts_chk CHECK (
                tva_collectee_centimes BETWEEN {$min} AND {$max}
                AND tva_deductible_centimes BETWEEN {$min} AND {$max}
                AND montant_net_centimes BETWEEN {$min} AND {$max}),
            ADD CONSTRAINT vat_snapshots_net_chk CHECK (
                CAST(montant_net_centimes AS DECIMAL(30,0)) =
                CAST(tva_collectee_centimes AS DECIMAL(30,0))
                - CAST(tva_deductible_centimes AS DECIMAL(30,0)))");
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'mysql') {
            DB::statement('ALTER TABLE vat_snapshots
                DROP CHECK vat_snapshots_net_chk,
                DROP CHECK vat_snapshots_amounts_chk,
                DROP CHECK vat_snapshots_period_chk,
                DROP CHECK vat_snapshots_dates_chk');
        }
    }

    private function assertExistingRowsAreValid(): void
    {
        $max = self::MAX;
        $min = -self::MAX;
        // DECIMAL(30,0) keeps subtraction exact even for signed BIGINT extremes.
        $rows = DB::cursor("SELECT s.id,
            CASE WHEN s.periode_debut IS NULL OR s.periode_fin IS NULL
                OR s.periode_debut NOT BETWEEN '1900-01-01' AND '2099-12-31'
                OR s.periode_fin NOT BETWEEN '1900-01-01' AND '2099-12-31'
                OR s.periode_debut > s.periode_fin THEN 1 ELSE 0 END AS bad_period,
            CASE WHEN s.tva_collectee_centimes IS NULL OR s.tva_deductible_centimes IS NULL
                OR s.montant_net_centimes IS NULL
                OR s.tva_collectee_centimes NOT BETWEEN {$min} AND {$max}
                OR s.tva_deductible_centimes NOT BETWEEN {$min} AND {$max}
                OR s.montant_net_centimes NOT BETWEEN {$min} AND {$max}
                THEN 1 ELSE 0 END AS bad_amount,
            CASE WHEN s.tva_collectee_centimes BETWEEN {$min} AND {$max}
                AND s.tva_deductible_centimes BETWEEN {$min} AND {$max}
                AND s.montant_net_centimes BETWEEN {$min} AND {$max}
                THEN CASE WHEN CAST(s.montant_net_centimes AS DECIMAL(30,0)) =
                    CAST(s.tva_collectee_centimes AS DECIMAL(30,0))
                    - CAST(s.tva_deductible_centimes AS DECIMAL(30,0))
                    THEN 0 ELSE 1 END
                ELSE 0 END AS bad_net,
            CASE WHEN s.user_id IS NULL OR u.id IS NULL THEN 1 ELSE 0 END AS bad_owner
            FROM vat_snapshots s LEFT JOIN users u ON u.id = s.user_id ORDER BY s.id");
        $violations = ['period' => [], 'amount' => [], 'net' => [], 'owner' => []];
        foreach ($rows as $row) {
            foreach (['period' => 'bad_period', 'amount' => 'bad_amount',
                'net' => 'bad_net', 'owner' => 'bad_owner'] as $rule => $column) {
                if ((int) $row->{$column} !== 0) {
                    $violations[$rule][] = (string) $row->id;
                }
            }
        }
        $messages = [];
        foreach ($violations as $rule => $ids) {
            if ($ids !== []) {
                $messages[] = $rule.' IDs ['.implode(',', $ids).']';
            }
        }
        if ($messages !== []) {
            throw new RuntimeException('VAT snapshot migration refused before DDL: '.implode('; ', $messages).'.');
        }
    }
};
