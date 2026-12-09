<?php

require __DIR__.'/../vendor/autoload.php';

$app = require __DIR__.'/../bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();
require __DIR__.'/IsolatedDatabaseGuard.php';

try {
    $target = \Konta\V2\IsolatedDatabaseGuard::assertSafe($app, false);
    fwrite(STDOUT, "KONTA V2 preflight accepted: {$target}.\n");
} catch (\Throwable $exception) {
    fwrite(STDERR, $exception->getMessage()."\n");
    exit(1);
}
