<?php

namespace Tests\Support;

use Illuminate\Support\Facades\DB;
use RuntimeException;

final class IndependentWorker
{
    private mixed $process;

    private function __construct(mixed $process, private string $stdout, private string $stderr)
    {
        $this->process = $process;
    }

    public static function start(array $command, array $environment, string $directory): self
    {
        $stdout = tempnam(sys_get_temp_dir(), 'konta-worker-out-');
        $stderr = tempnam(sys_get_temp_dir(), 'konta-worker-err-');
        if ($stdout === false || $stderr === false) {
            if ($stdout !== false) {
                @unlink($stdout);
            }
            throw new RuntimeException('Could not create worker output files.');
        }
        $process = proc_open($command, [1 => ['file', $stdout, 'w'], 2 => ['file', $stderr, 'w']], $pipes, $directory, $environment);
        if (! is_resource($process)) {
            @unlink($stdout);
            @unlink($stderr);
            throw new RuntimeException('Could not start independent worker.');
        }

        return new self($process, $stdout, $stderr);
    }

    public function running(): bool
    {
        return is_resource($this->process) && proc_get_status($this->process)['running'];
    }

    public static function markUserLockAttempt(string $marker, string $connectionId): void
    {
        // The parent sees the marker only when the worker reaches its actual locking SELECT.
        DB::connection()->beforeExecuting(static function (string $query) use ($marker, $connectionId): void {
            $sql = strtolower($query);
            if (str_contains($sql, 'users') && str_contains($sql, 'for update')) {
                file_put_contents($marker, $connectionId);
            }
        });
    }

    /** @return array{int, string} */
    public function wait(int $seconds): array
    {
        $deadline = microtime(true) + $seconds;
        do {
            $status = proc_get_status($this->process);
            if (! $status['running']) {
                $output = file_get_contents($this->stdout).file_get_contents($this->stderr);
                $closed = proc_close($this->process);
                $this->process = null;
                $this->removeOutput();

                return [$status['exitcode'] >= 0 ? $status['exitcode'] : $closed, $output];
            }
            usleep(50000);
        } while (microtime(true) < $deadline);

        $this->stop();
        throw new RuntimeException("Independent worker exceeded {$seconds} second timeout.");
    }

    public function stop(): void
    {
        if (is_resource($this->process)) {
            if ($this->running()) {
                proc_terminate($this->process);
                $deadline = microtime(true) + 1;
                while ($this->running() && microtime(true) < $deadline) {
                    usleep(50000);
                }
                if ($this->running()) {
                    proc_terminate($this->process, 9);
                    $deadline = microtime(true) + 1;
                    while ($this->running() && microtime(true) < $deadline) {
                        usleep(50000);
                    }
                }
            }
            if ($this->running()) {
                throw new RuntimeException('Independent worker could not be terminated.');
            }
            proc_close($this->process);
            $this->process = null;
        }
        $this->removeOutput();
    }

    private function removeOutput(): void
    {
        @unlink($this->stdout);
        @unlink($this->stderr);
    }
}
