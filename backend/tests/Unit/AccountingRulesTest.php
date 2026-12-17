<?php

namespace Tests\Unit;

use App\Support\AccountingRules;
use PHPUnit\Framework\TestCase;

class AccountingRulesTest extends TestCase
{
    public function test_large_identifiers_require_strings_beyond_json_integer_precision(): void
    {
        $this->assertTrue(AccountingRules::isCanonicalId(AccountingRules::MAX));
        $this->assertFalse(AccountingRules::isCanonicalId(AccountingRules::MAX + 1));
        $this->assertTrue(AccountingRules::isCanonicalId('9007199254740992'));
        $this->assertTrue(AccountingRules::isCanonicalId((string) PHP_INT_MAX));
        $this->assertFalse(AccountingRules::isCanonicalId('9223372036854775808'));
    }

    public function test_identifiers_reject_noncanonical_values_and_other_types(): void
    {
        foreach ([0, -1, '0', '01', '+1', '1.0', '1e3', ' 1', 1.0, true, null, []] as $value) {
            $this->assertFalse(AccountingRules::isCanonicalId($value));
        }

        $this->assertTrue(AccountingRules::isCanonicalId(1));
        $this->assertTrue(AccountingRules::isCanonicalId('1'));
    }
}
