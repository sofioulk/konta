<?php

namespace Tests\Unit;

use Konta\V2\IsolatedDatabaseGuard;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use RuntimeException;

require_once __DIR__.'/../../scripts/IsolatedDatabaseGuard.php';

final class IsolatedArtisanCommandGuardTest extends TestCase
{
    public function test_option_first_syntax_cannot_disagree_with_symfony_command_selection(): void
    {
        $arguments = ['--env', 'safe:read', 'safe:write'];
        $this->expectException(RuntimeException::class);
        IsolatedDatabaseGuard::assertNoTargetOverrides($arguments);
    }

    public function test_display_options_and_empty_input_do_not_override_a_target(): void
    {
        foreach ([[], ['--version'], ['--help'], ['--no-ansi', 'list']] as $arguments) {
            IsolatedDatabaseGuard::assertNoTargetOverrides($arguments);
            $this->addToAssertionCount(1);
        }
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

    public function test_command_abbreviation_still_reaches_the_write_guard(): void
    {
        $console = new \Symfony\Component\Console\Application;
        $console->setAutoExit(false);
        $console->setCatchExceptions(false);
        $console->addCommand((new \Symfony\Component\Console\Command\Command('migrate:fresh'))
            ->setCode(fn () => $this->fail('Unsafe abbreviated command executed.')));
        $events = new \Symfony\Component\EventDispatcher\EventDispatcher;
        $events->addListener(\Symfony\Component\Console\ConsoleEvents::COMMAND, function ($event) {
            $this->assertSame('migrate:fresh', $event->getCommand()->getName());
            IsolatedDatabaseGuard::assertArtisanCommandAllowed($event->getCommand()->getName(), ['mig:fr'], 'konta_db');
        });
        $console->setDispatcher($events);
        $this->expectException(RuntimeException::class);
        $console->run(new \Symfony\Component\Console\Input\ArgvInput(['artisan', 'mig:fr']),
            new \Symfony\Component\Console\Output\BufferedOutput);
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

    public function test_nested_artisan_write_is_guarded_before_a_database_connection(): void
    {
        $backend = dirname(__DIR__, 2);
        $prepend = tempnam(sys_get_temp_dir(), 'konta-nested-');
        file_put_contents($prepend, '<?php require '.var_export($backend.'/vendor/autoload.php', true).';
            \Illuminate\Console\Application::starting(function ($artisan) {
                $artisan->addCommand(new class extends \Illuminate\Console\Command {
                    protected $signature = "probe:nested";
                    public function handle(): int { return $this->call("migrate:fresh"); }
                });
            });');
        $worker = null;
        try {
            $worker = \Tests\Support\IndependentWorker::start(
                ['php', '-d', 'auto_prepend_file='.$prepend, 'artisan', 'probe:nested'],
                array_merge(getenv(), ['APP_ENV' => 'testing', 'DB_CONNECTION' => 'mysql',
                    'DB_DATABASE' => 'konta_db', 'DB_URL' => '']), $backend,
            );
            [$exit, $output] = $worker->wait(10);
            $this->assertNotSame(0, $exit);
            $this->assertStringContainsString('not the isolated MySQL configuration', $output);
        } finally {
            $worker?->stop();
            unlink($prepend);
        }
    }

    #[DataProvider('freshDatabaseCases')]
    public function test_fresh_installation_checks_identity_before_schema_emptiness(array $identity, string|false $objects, bool $accepted): void
    {
        $config = new \Illuminate\Config\Repository(['database' => [
            'default' => 'mysql', 'connections' => ['mysql' => [
                'driver' => 'mysql', 'host' => 'mysql', 'port' => '3306',
                'database' => 'konta_install_fixture', 'username' => 'konta_installer',
            ]],
        ]]);
        $pdo = $this->createMock(\PDO::class);
        $statement = $this->createMock(\PDOStatement::class);
        $statement->expects($this->once())->method('fetch')->willReturn($identity);
        $pdo->expects($this->once())->method('query')->willReturn($statement);
        if ($objects === false) {
            $pdo->expects($this->never())->method('prepare');
        } else {
            $schema = $this->createMock(\PDOStatement::class);
            $schema->expects($this->once())->method('execute')
                ->with(array_fill(0, 3, 'konta_install_fixture'))->willReturn(true);
            $schema->method('fetchColumn')->willReturn($objects);
            $pdo->expects($this->once())->method('prepare')->willReturn($schema);
        }
        $connection = $this->createMock(\Illuminate\Database\Connection::class);
        $connection->expects($this->once())->method('getPdo')->willReturn($pdo);
        $db = $this->createMock(\Illuminate\Database\DatabaseManager::class);
        $db->method('connection')->with('mysql')->willReturn($connection);
        $app = $this->createMock(\Illuminate\Foundation\Application::class);
        $app->method('configurationIsCached')->willReturn(false);
        $app->expects($this->exactly(2))->method('make')->willReturnMap([['config', [], $config], ['db', [], $db]]);
        if (! $accepted) {
            $this->expectException(RuntimeException::class);
        }
        IsolatedDatabaseGuard::assertFreshMysql($app, 'konta_install_fixture');
        $this->addToAssertionCount(1);
    }

    public static function freshDatabaseCases(): array
    {
        $identity = ['db' => 'konta_install_fixture', 'principal' => 'konta_installer@%',
            'uuid' => '11111111-2222-3333-4444-555555555555'];
        return [
            'empty verified database' => [$identity, '0', true],
            'existing tables or partial upgrade' => [$identity, '1', false],
            'missing identity' => [[], false, false],
            'wrong database' => [[...$identity, 'db' => 'konta_db'], false, false],
            'wrong principal' => [[...$identity, 'principal' => 'root@localhost'], false, false],
            'missing server identity' => [[...$identity, 'uuid' => null], false, false],
        ];
    }
}
