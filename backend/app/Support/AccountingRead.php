<?php

namespace App\Support;

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

final class AccountingRead
{
    public static function consistent(callable $read): mixed
    {
        try {
            return DB::transaction(function () use ($read) {
                if (DB::getDriverName() === 'mysql') {
                    // This system-variable read does not establish an InnoDB row snapshot.
                    $isolation = DB::selectOne('SELECT @@session.transaction_isolation AS isolation_level')->isolation_level;
                    abort_unless(strtoupper((string) $isolation) === 'REPEATABLE-READ', response()->json([
                        'message' => 'Une lecture cohérente des données comptables est indisponible.',
                    ], 503));
                }
                return $read();
            });
        } catch (QueryException $exception) {
            report($exception);
            abort(response()->json(['message' => 'Les données comptables sont temporairement indisponibles.'], 503));
        }
    }
}
