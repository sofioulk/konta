<?php

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;
use RuntimeException;
use Tests\Support\IndependentWorker;

class IndependentWorkerTest extends TestCase
{
    public function test_timeout_terminates_a_stalled_worker(): void
    {
        $marker = tempnam(sys_get_temp_dir(), 'konta-worker-pid-');
        unlink($marker);
        $worker = IndependentWorker::start(
            ['php', '-r', 'file_put_contents($argv[1], getmypid()); sleep(10);', $marker],
            getenv(), __DIR__,
        );
        $started = microtime(true);
        try {
            $worker->wait(1);
            $this->fail('The stalled worker should have timed out.');
        } catch (RuntimeException $exception) {
            $this->assertStringContainsString('exceeded 1 second timeout', $exception->getMessage());
            $this->assertLessThan(3, microtime(true) - $started);
            $this->assertFalse($worker->running());
            $this->assertFileExists($marker);
            if (function_exists('posix_kill')) {
                $this->assertFalse(posix_kill((int) file_get_contents($marker), 0));
            }
        } finally {
            $worker->stop();
            @unlink($marker);
        }
    }
}
