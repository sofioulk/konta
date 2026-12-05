<?php

namespace Tests\Feature;

use Tests\TestCase;

class GuestAuthenticationTest extends TestCase
{
    public function test_protected_api_routes_return_json_401_without_an_accept_header(): void
    {
        foreach (['/api/user', '/api/comptes'] as $path) {
            $this->get($path)
                ->assertUnauthorized()
                ->assertHeader('Content-Type', 'application/json')
                ->assertExactJson(['message' => 'Unauthenticated.']);
        }
    }
}
