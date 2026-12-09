<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    protected function setUpTraits()
    {
        require_once __DIR__.'/../scripts/IsolatedDatabaseGuard.php';
        \Konta\V2\IsolatedDatabaseGuard::assertSafe($this->app);

        return parent::setUpTraits();
    }
}
