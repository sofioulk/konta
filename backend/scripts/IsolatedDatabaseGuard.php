<?php

namespace Konta\V2;

use Illuminate\Contracts\Foundation\Application;
use PDO;
use RuntimeException;

final class IsolatedDatabaseGuard
{
    public static function commandFromArguments(array $arguments): string
    {
        $command = $arguments[0] ?? null;
        if (! is_string($command) || $command === '' || str_starts_with($command, '-')) {
            throw new RuntimeException('KONTA V2 Artisan command refused: put the exact command first.');
        }

        return $command;
    }

    public static function assertExactArtisanCommand(string $command, array $installedCommands): void
    {
        // Symfony accepts abbreviations. Only the installed canonical name may reach a guarded command.
        if (! isset($installedCommands[$command]) || $installedCommands[$command] !== $command) {
            throw new RuntimeException('KONTA V2 Artisan command refused: use an exact installed command name.');
        }
    }

    public static function assertArtisanCommandAllowed(string $command, array $arguments, string $target): void
    {
        if (! in_array($target, ['isolated-mysql', 'synthetic-legacy-mysql'], true)) {
            throw new RuntimeException('KONTA V2 Artisan command refused: target is unverified.');
        }

        foreach ($arguments as $argument) {
            if (preg_match('/^--(?:database|env|prune)(?:=|$)/', $argument)) {
                throw new RuntimeException('KONTA V2 Artisan command refused: connection, environment or prune override.');
            }
        }

        if ($target === 'isolated-mysql') {
            return;
        }

        // The synthetic legacy fixture permits inspection and forward migration only.
        $allowed = $command === 'migrate'
            ? ['--force', '--step', '--isolated', '--pretend']
            : ($command === 'migrate:status' ? ['--pending'] : []);
        if (! in_array($command, ['migrate', 'migrate:status'], true)) {
            throw new RuntimeException('KONTA V2 Artisan command refused: protected legacy operation.');
        }

        foreach ($arguments as $argument) {
            if ($argument === $command) {
                continue;
            }
            if (! in_array($argument, [...$allowed, '--help', '-h', '--no-interaction', '-n', '--ansi', '--no-ansi', '--quiet', '-q', '--verbose', '-v', '-vv', '-vvv'], true)) {
                throw new RuntimeException('KONTA V2 Artisan command refused: protected legacy option or argument.');
            }
        }
    }

    public static function assertSafe(
        Application $app,
        bool $allowMemorySqlite = true,
        bool $allowLegacyRehearsal = false
    ): string
    {
        if ($app->configurationIsCached()) {
            throw new RuntimeException('KONTA V2 database access refused: cached configuration.');
        }

        $config = $app->make('config');
        $name = $config->get('database.default');
        $connection = $config->get('database.connections.'.$name);
        if (! is_array($connection) || ! empty($connection['url']) || getenv('DB_URL')) {
            throw new RuntimeException('KONTA V2 database access refused: unknown connection or DB_URL.');
        }

        if ($name === 'sqlite' && $allowMemorySqlite) {
            if (getenv('KONTA_TEST_SQLITE_MEMORY') !== '1'
                || ($connection['driver'] ?? null) !== 'sqlite'
                || ($connection['database'] ?? null) !== ':memory:'
                || $config->get('session.driver') !== 'array'
                || $config->get('cache.default') !== 'array') {
                throw new RuntimeException('KONTA V2 database access refused: SQLite must be explicit in-memory test storage.');
            }

            return 'sqlite-memory';
        }

        $legacy = $allowLegacyRehearsal && getenv('KONTA_TEST_DB_WRITE') === 'isolated-legacy';
        $expectedDatabase = $legacy ? 'konta_phase3_legacy' : 'konta_phase3_test';
        $expectedUser = $legacy ? 'konta_phase3_legacy' : 'konta_phase3';
        $expectedOptIn = $legacy ? 'isolated-legacy' : 'isolated';

        if ($name !== 'mysql'
            || getenv('KONTA_TEST_DB_WRITE') !== $expectedOptIn
            || getenv('KONTA_TEST_PROJECT') !== 'konta-phase3-test'
            || ($connection['driver'] ?? null) !== 'mysql'
            || ($connection['host'] ?? null) !== 'mysql'
            || (string) ($connection['port'] ?? '') !== '3306'
            || ($connection['database'] ?? null) !== $expectedDatabase
            || ($connection['username'] ?? null) !== $expectedUser
            || ! empty($connection['unix_socket'])
            || $config->get('session.driver') !== 'database'
            || ! in_array($config->get('session.connection'), [null, 'mysql'], true)
            || $config->get('cache.default') !== 'database'
            || ! in_array($config->get('cache.stores.database.connection'), [null, 'mysql'], true)
            || ! in_array($config->get('cache.stores.database.lock_connection'), [null, 'mysql'], true)) {
            throw new RuntimeException('KONTA V2 database access refused: target or storage is not the isolated MySQL configuration.');
        }

        $expectedUuid = getenv('KONTA_TEST_MYSQL_UUID');
        if (! is_string($expectedUuid) || ! preg_match('/^[0-9a-f-]{36}$/i', $expectedUuid)) {
            throw new RuntimeException('KONTA V2 database access refused: test server identity is unverified.');
        }

        $pdo = $app->make('db')->connection($name)->getPdo();
        $actual = $pdo->query('SELECT @@server_uuid AS uuid, DATABASE() AS db, CURRENT_USER() AS principal')
            ->fetch(PDO::FETCH_ASSOC);
        if (($actual['uuid'] ?? null) !== $expectedUuid
            || ($actual['db'] ?? null) !== $expectedDatabase
            || ! str_starts_with((string) ($actual['principal'] ?? ''), $expectedUser.'@')) {
            throw new RuntimeException('KONTA V2 database access refused: connected server identity differs from the test server.');
        }

        return $legacy ? 'synthetic-legacy-mysql' : 'isolated-mysql';
    }
}
