<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Konta\V2\IsolatedDatabaseGuard;
use RuntimeException;

class InstallApplication extends Command
{
    protected $signature = 'app:install {database : Exact name of the empty MySQL database to initialize}';

    protected $description = 'Initialize a verified empty database, preserving any existing application key';

    public function handle(): int
    {
        require_once base_path('scripts/IsolatedDatabaseGuard.php');
        IsolatedDatabaseGuard::assertFreshMysql($this->laravel, $this->argument('database'));

        if ((string) config('app.key') === '') {
            $path = $this->laravel->environmentFilePath();
            $contents = is_file($path) ? file_get_contents($path) : '';
            $environment = \Dotenv\Dotenv::parse($contents);
            if (! array_key_exists('APP_KEY', $environment) || (string) $environment['APP_KEY'] !== ''
                || ! preg_match('/^APP_KEY=[ \t]*\r?$/m', $contents)) {
                throw new RuntimeException('KONTA installation refused: prepare an empty APP_KEY in the new environment file; an existing key will not be replaced.');
            }
            if ($this->call('key:generate', ['--force' => true]) !== self::SUCCESS || (string) config('app.key') === '') {
                throw new RuntimeException('KONTA installation refused: application key could not be initialized.');
            }
        }

        // Use Laravel's migrator only after the empty-database check. This needs
        // no exception to the ordinary (including nested) migration command guard.
        $migrator = $this->laravel->make('migrator');
        $migrator->getRepository()->createRepository();
        $migrator->setOutput($this->output)->run([database_path('migrations')]);
        $this->components->info('Installation terminée, sans seed.');
        return self::SUCCESS;
    }
}
