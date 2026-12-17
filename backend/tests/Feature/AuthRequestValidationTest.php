<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class AuthRequestValidationTest extends TestCase
{
    use RefreshDatabase;

    public function test_session_requirement_precedes_credential_validation_and_user_queries(): void
    {
        $userQueries = [];
        DB::listen(function ($query) use (&$userQueries): void {
            if (str_contains(strtolower($query->sql), 'users')) {
                $userQueries[] = $query->sql;
            }
        });
        $this->withHeaders(['Origin' => 'http://untrusted.invalid', 'Referer' => 'http://untrusted.invalid/']);

        foreach (['/api/register', '/api/login'] as $path) {
            $this->postJson($path, ['email' => 'order@example.invalid', 'password' => [], 'name' => []])
                ->assertForbidden()->assertExactJson(['message' => 'La requête ne peut pas être traitée.']);
        }

        $this->assertSame([], $userQueries);
        $this->assertDatabaseCount('users', 0);
    }

    public function test_profile_authentication_and_expected_user_precede_validation(): void
    {
        $this->withHeaders(['Origin' => 'http://localhost:5173', 'Referer' => 'http://localhost:5173/']);
        $invalid = ['email' => null, 'nom' => 'a', 'nomEntreprise' => []];
        $this->patchJson('/api/user', $invalid)
            ->assertUnauthorized()->assertExactJson(['message' => 'Unauthenticated.']);

        $user = User::factory()->create(['name' => 'Original Name']);
        $this->actingAs($user, 'web')->withHeader('X-Konta-Expected-User', '0');
        $this->patchJson('/api/user', $invalid)->assertStatus(409)->assertExactJson([
            'message' => 'La session a changé. Vérifiez le compte connecté avant de continuer.',
            'code' => 'SESSION_CHANGED',
        ]);
        $this->assertSame('Original Name', $user->fresh()->name);
    }

    public function test_immutable_email_error_precedes_other_profile_errors_including_null(): void
    {
        $this->withHeaders(['Origin' => 'http://localhost:5173', 'Referer' => 'http://localhost:5173/']);
        $user = User::factory()->create(['name' => 'Original Name']);
        $this->actingAs($user, 'web');

        foreach ([null, [], 'changed@example.invalid'] as $email) {
            $this->patchJson('/api/user', ['email' => $email, 'nom' => 'a', 'nomEntreprise' => []])
                ->assertUnprocessable()->assertExactJson([
                    'message' => 'L’adresse e-mail ne peut pas être modifiée ici.',
                    'errors' => ['email' => ['L’adresse e-mail ne peut pas être modifiée ici.']],
                ]);
        }

        $this->assertSame('Original Name', $user->fresh()->name);
        $this->assertSame($user->email, $user->fresh()->email);
    }
}
