<?php

namespace Tests\Unit;

use Konta\V2\IsolatedDatabaseGuard;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use RuntimeException;
use Symfony\Component\Console\Input\ArgvInput;

require_once __DIR__.'/../../scripts/IsolatedDatabaseGuard.php';

final class IsolatedArtisanCommandGuardTest extends TestCase
{
    public function test_original_upgrade_does_not_allow_other_commands_or_options(): void
    {
        $app = $this->createMock(\Illuminate\Foundation\Application::class);
        $app->expects($this->never())->method('make');
        foreach ([['migrate:fresh'], ['db:wipe'], ['migrate', '--seed'], ['migrate', '--database=other']] as $arguments) {
            try {
                IsolatedDatabaseGuard::assertApprovedOriginalUpgrade($app, $arguments);
                $this->fail('Unapproved original operation was allowed.');
            } catch (RuntimeException $error) {
                $this->assertStringContainsString('only the approved forward migration', $error->getMessage());
            }
        }
    }

    #[DataProvider('originalUpgradeCases')]
    public function test_original_upgrade_consumes_only_a_matching_receipt(string $change): void
    {
        $directory = dirname(__DIR__, 2).'/database/migrations';
        $hashes = [];
        foreach (glob($directory.'/*.php') as $file) {
            $hashes[basename($file)] = hash_file('sha256', $file);
        }
        ksort($hashes);
        $ledger = array_map(fn ($file) => [basename($file, '.php'), '1'], array_slice(array_keys($hashes), 0, 6));
        $receipt = ['purpose' => 'KONTA INT-4', 'expires' => time() + 600,
            'migrationHashes' => $hashes, 'ledger' => $ledger, 'serverUuid' => 'simulated-original-server'];
        if ($change === 'expired') $receipt['expires'] = time() - 1;
        if ($change === 'source') $receipt['migrationHashes'][array_key_first($hashes)] = 'different';
        if ($change === 'ledger') $ledger[] = ['unexpected', '2'];
        $identity = ['uuid' => $change === 'server' ? 'other-server' : 'simulated-original-server',
            'db' => 'konta_db', 'principal' => 'konta@%'];
        $identityStatement = $this->createStub(\PDOStatement::class);
        $identityStatement->method('fetch')->willReturn($identity);
        $ledgerStatement = $this->createStub(\PDOStatement::class);
        $ledgerStatement->method('fetchAll')->willReturn($ledger);
        $pdo = $this->createStub(\PDO::class);
        $pdo->method('query')->willReturnOnConsecutiveCalls($identityStatement, $ledgerStatement);
        $db = $this->createStub(\Illuminate\Database\DatabaseManager::class);
        $connection = $this->createStub(\Illuminate\Database\MySqlConnection::class);
        $connection->method('getPdo')->willReturn($pdo);
        $db->method('connection')->willReturn($connection);
        $config = new \Illuminate\Config\Repository(['database' => ['default' => 'mysql',
            'connections' => ['mysql' => ['driver' => 'mysql', 'host' => 'mysql', 'port' => 3306,
                'database' => 'konta_db', 'username' => 'konta']]]]);
        $app = $this->createStub(\Illuminate\Foundation\Application::class);
        $app->method('configurationIsCached')->willReturn(false);
        $app->method('databasePath')->willReturn($directory.'/*.php');
        $app->method('make')->willReturnCallback(fn ($name) => $name === 'config' ? $config : $db);
        $file = tempnam(sys_get_temp_dir(), 'konta-int4-');
        file_put_contents($file, json_encode($receipt));
        $previous = getenv('KONTA_INT4_UPGRADE_RECEIPT');
        putenv('KONTA_INT4_UPGRADE_RECEIPT='.$file);
        try {
            if ($change !== 'none') $this->expectException(RuntimeException::class);
            IsolatedDatabaseGuard::assertApprovedOriginalUpgrade($app, ['migrate', '--force', '--no-interaction', '--no-ansi']);
            $this->assertFileDoesNotExist($file);
            $this->expectException(RuntimeException::class);
            IsolatedDatabaseGuard::assertApprovedOriginalUpgrade($app, ['migrate', '--force', '--no-interaction', '--no-ansi']);
        } finally {
            putenv($previous === false ? 'KONTA_INT4_UPGRADE_RECEIPT' : 'KONTA_INT4_UPGRADE_RECEIPT='.$previous);
            if (is_file($file)) unlink($file);
        }
    }

    public static function originalUpgradeCases(): array
    {
        return array_map(fn ($change) => [$change], ['none', 'expired', 'source', 'server', 'ledger']);
    }

    public function test_option_first_syntax_cannot_disagree_with_symfony_command_selection(): void
    {
        $arguments = ['--env', 'safe:read', 'safe:write'];
        $input = new ArgvInput(['artisan', ...$arguments]);

        $this->assertSame('safe:read', $input->getFirstArgument());
        $this->expectException(RuntimeException::class);
        IsolatedDatabaseGuard::commandFromArguments($arguments);
    }

    public function test_canonical_command_first_syntax_is_accepted(): void
    {
        $this->assertSame('safe:read', IsolatedDatabaseGuard::commandFromArguments(['safe:read', '--no-ansi']));
    }

    public function test_forward_migration_and_read_only_status_are_allowed_on_verified_legacy(): void
    {
        IsolatedDatabaseGuard::assertArtisanCommandAllowed('migrate', ['migrate', '--force', '--no-interaction'], 'synthetic-legacy-mysql');
        IsolatedDatabaseGuard::assertArtisanCommandAllowed('migrate:status', ['migrate:status', '--no-ansi'], 'synthetic-legacy-mysql');
        $this->addToAssertionCount(2);
    }

    public function test_disposable_target_allows_migration_and_reset_commands(): void
    {
        foreach (['migrate', 'migrate:fresh', 'migrate:refresh', 'migrate:reset', 'migrate:rollback', 'db:seed', 'db:wipe', 'schema:dump'] as $command) {
            IsolatedDatabaseGuard::assertArtisanCommandAllowed($command, [$command], 'isolated-mysql');
            $this->addToAssertionCount(1);
        }
    }

    #[DataProvider('blockedLegacyCommands')]
    public function test_legacy_destructive_commands_are_refused_before_execution(string $command, array $arguments): void
    {
        $this->expectException(RuntimeException::class);
        IsolatedDatabaseGuard::assertArtisanCommandAllowed($command, $arguments, 'synthetic-legacy-mysql');
    }

    public static function blockedLegacyCommands(): array
    {
        return [
            'fresh' => ['migrate:fresh', ['migrate:fresh']],
            'refresh' => ['migrate:refresh', ['migrate:refresh']],
            'reset' => ['migrate:reset', ['migrate:reset']],
            'rollback' => ['migrate:rollback', ['migrate:rollback']],
            'wipe' => ['db:wipe', ['db:wipe']],
            'seed' => ['db:seed', ['db:seed']],
            'migration seeding' => ['migrate', ['migrate', '--seed']],
            'schema pruning' => ['schema:dump', ['schema:dump', '--prune']],
            'alternate database' => ['migrate', ['migrate', '--database=konta_db']],
            'alternate environment' => ['migrate', ['migrate', '--env=production']],
            'alternate path' => ['migrate', ['migrate', '--path=elsewhere']],
        ];
    }

    #[DataProvider('blockedTargets')]
    public function test_unverified_or_original_target_is_refused(string $target): void
    {
        $this->expectException(RuntimeException::class);
        IsolatedDatabaseGuard::assertArtisanCommandAllowed('migrate', ['migrate'], $target);
    }

    public static function blockedTargets(): array
    {
        return ['original' => ['konta_db'], 'unknown' => ['unknown']];
    }

    public function test_connection_and_environment_overrides_are_refused_on_disposable(): void
    {
        foreach ([['migrate', '--database', 'other'], ['migrate', '--env', 'production']] as $arguments) {
            try {
                IsolatedDatabaseGuard::assertArtisanCommandAllowed('migrate', $arguments, 'isolated-mysql');
                $this->fail('Override was accepted.');
            } catch (RuntimeException) {
                $this->addToAssertionCount(1);
            }
        }
    }

    public function test_command_abbreviation_is_refused(): void
    {
        $this->expectException(RuntimeException::class);
        IsolatedDatabaseGuard::assertExactArtisanCommand('mig:fr', ['migrate:fresh' => 'migrate:fresh']);
    }

    public function test_original_database_is_refused_before_opening_a_connection(): void
    {
        $config = new \Illuminate\Config\Repository([
            'database' => [
                'default' => 'mysql',
                'connections' => ['mysql' => [
                    'driver' => 'mysql', 'host' => 'mysql', 'port' => '3306',
                    'database' => 'konta_db', 'username' => 'konta',
                ]],
            ],
            'session' => ['driver' => 'database'],
            'cache' => ['default' => 'database'],
        ]);
        $app = $this->createMock(\Illuminate\Foundation\Application::class);
        $app->method('configurationIsCached')->willReturn(false);
        $app->expects($this->once())->method('make')->with('config')->willReturn($config);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('not the isolated MySQL configuration');
        IsolatedDatabaseGuard::assertSafe($app, false);
    }
}
