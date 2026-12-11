<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\User;
use App\Support\AccountClassification;
use App\Support\InitialLedger;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Timebox;
use InvalidArgumentException;
use RuntimeException;
use Tests\TestCase;

class AuthProfileTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withHeaders(['Origin' => 'http://localhost:5173', 'Referer' => 'http://localhost:5173/']);
    }

    private function registration(string $email, string $password = 'student-test-password-2026'): array
    {
        return [
            'name' => 'Synthetic Student',
            'email' => $email,
            'password' => $password,
            'password_confirmation' => $password,
        ];
    }

    public function test_profile_ids_are_exact_decimal_strings_in_all_four_responses(): void
    {
        $email = 'profile-id@example.invalid';
        $registered = $this->postJson('/api/register', $this->registration($email))->assertCreated()->json();
        $id = (string) User::where('email', $email)->value('id');
        $this->assertSame($id, $registered['id']);
        $this->assertSame($id, $this->getJson('/api/user')->assertOk()->json('id'));
        $this->assertSame($id, $this->patchJson('/api/user', ['nom' => 'New Name'])->assertOk()->json('id'));
        $this->postJson('/api/logout')->assertNoContent();
        $this->assertSame($id, $this->postJson('/api/login', [
            'email' => $email, 'password' => 'student-test-password-2026',
        ])->assertOk()->json('id'));
    }

    public function test_large_user_id_is_not_rounded_in_profile_responses(): void
    {
        $id = '9007199254740993';
        $user = User::factory()->create(['id' => $id, 'email' => 'large-id@example.invalid']);
        $this->assertSame($id, $this->postJson('/api/login', [
            'email' => $user->email, 'password' => 'password',
        ])->assertOk()->json('id'));
        $this->assertSame($id, $this->getJson('/api/user')->assertOk()->json('id'));
        $this->assertSame($id, $this->patchJson('/api/user', ['nom' => 'Large ID'])->assertOk()->json('id'));
    }

    public function test_registration_and_login_without_a_session_are_refused_before_writes(): void
    {
        $this->withHeaders(['Origin' => 'http://untrusted.invalid', 'Referer' => 'http://untrusted.invalid/']);
        $this->postJson('/api/register', $this->registration('no-session@example.invalid'))->assertStatus(403);
        $this->postJson('/api/login', ['email' => 'no-session@example.invalid', 'password' => 'password'])->assertStatus(403);
        $this->assertSame(0, User::count());
        $this->assertSame(0, DB::table('accounts')->count());
        $this->assertSame(0, DB::table('journals')->count());
    }

    public function test_hash_shaped_passwords_are_treated_as_literal_input(): void
    {
        foreach (['argon2id', 'bcrypt'] as $algorithm) {
            $preimage = 'synthetic-preimage-2026';
            $literal = Hash::driver($algorithm)->make($preimage);
            $email = $algorithm.'-literal@example.invalid';
            $this->postJson('/api/register', $this->registration($email, $literal))->assertCreated();
            $stored = User::where('email', $email)->firstOrFail()->getAuthPassword();
            $this->assertSame('argon2id', password_get_info($stored)['algoName']);
            $this->assertFalse(hash_equals($literal, $stored));
            $this->assertTrue(Hash::driver('argon2id')->check($literal, $stored));
            $this->assertFalse(Hash::driver('argon2id')->check($preimage, $stored));
            $this->postJson('/api/logout')->assertNoContent();
            $this->postJson('/api/login', ['email' => $email, 'password' => $preimage])->assertUnprocessable();
            $this->postJson('/api/login', ['email' => $email, 'password' => $literal])->assertOk();
            $this->postJson('/api/logout')->assertNoContent();
        }
    }

    public function test_email_uniqueness_race_returns_validation_and_keeps_only_the_winner_ledger(): void
    {
        $email = 'race@example.invalid';
        $inserted = false;
        DB::listen(function ($query) use ($email, &$inserted): void {
            if (! $inserted && str_contains(strtolower($query->sql), 'users')
                && str_contains(strtolower($query->sql), 'count(')) {
                $inserted = true;
                $winner = User::factory()->create(['email' => $email]);
                InitialLedger::seed($winner);
            }
        });

        $this->postJson('/api/register', $this->registration($email))
            ->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->assertTrue($inserted);
        $this->assertSame(1, User::where('email', $email)->count());
        $this->assertSame(10, DB::table('accounts')->count());
        $this->assertSame(5, DB::table('journals')->count());
    }

    public function test_profile_is_owned_and_company_name_can_be_set_cleared_and_limited(): void
    {
        $registered = $this->postJson('/api/register', $this->registration('owner@example.invalid'))
            ->assertCreated()->assertJsonStructure(['id', 'nom', 'email', 'nomEntreprise'])
            ->assertJsonPath('nom', 'Synthetic Student')
            ->assertJsonPath('email', 'owner@example.invalid')
            ->assertJsonPath('nomEntreprise', null)->json();
        $other = User::factory()->create();
        $before = DB::table('users')->where('id', $registered['id'])->first();

        $this->getJson('/api/user')->assertOk()->assertJsonPath('nomEntreprise', null);
        $company = str_repeat('A', 255);
        $this->patchJson('/api/user', [
            'id' => $other->id, 'nom' => 'Updated Student', 'nomEntreprise' => $company,
        ])->assertOk()->assertJsonPath('nom', 'Updated Student')
            ->assertJsonPath('nomEntreprise', $company);
        $this->assertNull($other->fresh()->nom_entreprise);
        $this->patchJson('/api/user', ['nomEntreprise' => '   '])
            ->assertOk()->assertJsonPath('nomEntreprise', null);
        $this->patchJson('/api/user', ['nomEntreprise' => '0'])
            ->assertOk()->assertJsonPath('nomEntreprise', '0');
        $this->patchJson('/api/user', ['nomEntreprise' => null])
            ->assertOk()->assertJsonPath('nomEntreprise', null);
        $this->patchJson('/api/user', ['nomEntreprise' => str_repeat('B', 256)])
            ->assertUnprocessable()->assertJsonValidationErrors('nomEntreprise');
        $this->patchJson('/api/user', ['email' => 'changed@example.invalid'])
            ->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->patchJson('/api/user', ['email' => null])
            ->assertUnprocessable()->assertJsonValidationErrors('email');

        $after = DB::table('users')->where('id', $registered['id'])->first();
        $this->assertSame($before->email, $after->email);
        $this->assertTrue(hash_equals($before->password, $after->password));
        $this->assertSame($before->email_verified_at, $after->email_verified_at);
        $this->assertSame($before->remember_token, $after->remember_token);
    }

    public function test_name_and_company_limits_count_unicode_characters(): void
    {
        $this->postJson('/api/register', [
            ...$this->registration('short-name@example.invalid'), 'name' => '😀',
        ])->assertUnprocessable()->assertJsonValidationErrors('name');
        $this->postJson('/api/register', [
            ...$this->registration('long-name@example.invalid'), 'name' => str_repeat('😀', 256),
        ])->assertUnprocessable()->assertJsonValidationErrors('name');

        $name = str_repeat('😀', 255);
        $this->postJson('/api/register', [
            ...$this->registration('unicode-name@example.invalid'), 'name' => $name,
        ])->assertCreated()->assertJsonPath('nom', $name);
        $this->patchJson('/api/user', ['nom' => '😀'])
            ->assertUnprocessable()->assertJsonValidationErrors('nom');
        $this->patchJson('/api/user', ['nomEntreprise' => str_repeat('😀', 256)])
            ->assertUnprocessable()->assertJsonValidationErrors('nomEntreprise');
        $this->patchJson('/api/user', ['nom' => $name, 'nomEntreprise' => $name])
            ->assertOk()->assertJsonPath('nom', $name)->assertJsonPath('nomEntreprise', $name);
    }

    public function test_password_minimum_counts_astral_characters_without_truncation(): void
    {
        $password = str_repeat('🌿', 13).'A9';
        $this->assertSame(15, mb_strlen($password));
        $this->postJson('/api/register', $this->registration('astral-short@example.invalid', str_repeat('🌿', 13).'A'))
            ->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->postJson('/api/register', $this->registration('astral@example.invalid', $password))
            ->assertCreated();
        $this->postJson('/api/logout')->assertNoContent();
        $this->postJson('/api/login', ['email' => 'astral@example.invalid', 'password' => $password.'x'])
            ->assertUnprocessable();
        $this->postJson('/api/login', ['email' => 'astral@example.invalid', 'password' => $password])
            ->assertOk();
    }

    public function test_registration_creates_exactly_one_private_starter_ledger(): void
    {
        $oldUser = User::factory()->create();
        Account::create([
            'user_id' => $oldUser->id, 'numero_compte' => '3421',
            'libelle_compte' => 'Existing choice', 'type_compte' => 'Actif',
        ]);

        $registered = $this->postJson('/api/register', $this->registration('new@example.invalid'))
            ->assertCreated()->assertJsonPath('nomEntreprise', null)->json();
        $id = $registered['id'];
        $this->assertSame(2, User::count());
        $this->assertSame(
            ['1111', '1117', '3421', '3455', '4411', '4455', '5141', '5161', '6111', '7111'],
            DB::table('accounts')->where('user_id', $id)->orderBy('numero_compte')->pluck('numero_compte')->all(),
        );
        foreach (DB::table('accounts')->where('user_id', $id)->get() as $account) {
            $this->assertSame(AccountClassification::forNumber($account->numero_compte), $account->type_compte);
        }
        $this->assertSame(
            ['AC', 'BQ', 'CA', 'OD', 'VE'],
            DB::table('journals')->where('user_id', $id)->orderBy('code_journal')->pluck('code_journal')->all(),
        );
        $this->assertSame(0, DB::table('entries')->where('user_id', $id)->count());
        $this->assertSame(0, DB::table('vat_snapshots')->where('user_id', $id)->count());
        $this->assertSame(1, DB::table('accounts')->where('user_id', $oldUser->id)->count());
        $this->assertDatabaseMissing('accounts', ['user_id' => $oldUser->id, 'numero_compte' => '1111']);
        $this->assertDatabaseMissing('accounts', ['user_id' => $oldUser->id, 'numero_compte' => '1117']);

        $this->artisan('migrate', ['--force' => true])->assertSuccessful();
        $this->artisan('db:seed')->assertSuccessful();
        $this->assertSame(10, DB::table('accounts')->where('user_id', $id)->count());
        $this->assertSame(1, DB::table('accounts')->where('user_id', $oldUser->id)->count());
    }

    public function test_registration_rolls_back_user_when_initial_ledger_fails(): void
    {
        Account::creating(function (Account $account): void {
            if ($account->numero_compte === '3421') {
                throw new RuntimeException('Synthetic ledger failure');
            }
        });

        $this->postJson('/api/register', $this->registration('rollback@example.invalid'))
            ->assertStatus(500);
        $this->assertDatabaseMissing('users', ['email' => 'rollback@example.invalid']);
        $this->assertSame(0, DB::table('accounts')->count());
        $this->assertSame(0, DB::table('journals')->count());
    }

    public function test_account_classification_has_eight_families_and_rejects_bad_numbers(): void
    {
        $expected = [
            '1111' => 'Financement permanent', '2000' => 'Actif',
            '3421' => 'Actif', '4411' => 'Passif', '5141' => 'Trésorerie',
            '6111' => 'Charges', '7111' => 'Produits', '8000' => 'Résultats',
        ];
        foreach ($expected as $number => $type) {
            $this->assertSame($type, AccountClassification::forNumber($number));
        }
        $this->assertCount(7, array_unique(array_values($expected)));

        foreach (['0000', '9999', '123', '12345678901', '1ABC', '1é45'] as $number) {
            try {
                AccountClassification::forNumber($number);
                $this->fail('Invalid account number was accepted.');
            } catch (InvalidArgumentException) {
                $this->addToAssertionCount(1);
            }
        }
    }

    public function test_registration_rejects_short_unconfirmed_and_duplicate_credentials(): void
    {
        $this->postJson('/api/register', $this->registration('short@example.invalid', 'Une phrase sûr'))
            ->assertUnprocessable()->assertJsonValidationErrors('password');
        $unconfirmed = $this->registration('missing-confirmation@example.invalid');
        unset($unconfirmed['password_confirmation']);
        $this->postJson('/api/register', $unconfirmed)
            ->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->postJson('/api/register', [
            ...$this->registration('mismatch@example.invalid'),
            'password_confirmation' => 'different-confirmation',
        ])->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->assertSame(0, User::count());
    }

    public function test_exactly_fifteen_character_password_is_accepted(): void
    {
        $this->assertSame(15, mb_strlen('Une phrase sûre'));
        $this->assertGreaterThan(15, strlen('Une phrase sûre'));
        $this->postJson('/api/register', $this->registration('minimum@example.invalid', 'Une phrase sûre'))
            ->assertCreated();
        $this->assertSame(1, User::count());
    }

    public function test_registration_rejects_obvious_passwords_but_accepts_long_passphrases(): void
    {
        $this->withoutMiddleware(\Illuminate\Routing\Middleware\ThrottleRequests::class);
        foreach ([
            'passwordpassword', 'PasswordPassword', 'password123456789', '123456789012345',
            '12345678901234567890', 'qwertyuiopasdfgh', 'azertyuiopqsdfgh', str_repeat('x', 15), str_repeat('é', 15), str_repeat('été ', 32),
        ] as $password) {
            $this->postJson('/api/register', $this->registration('rejected@example.invalid', $password))
                ->assertUnprocessable()->assertJsonPath('errors.password.0',
                    'Ce mot de passe est trop prévisible. Choisissez une phrase de passe moins courante.');
        }
        $this->assertDatabaseCount('users', 0);
        $this->assertDatabaseCount('accounts', 0);
        $this->assertDatabaseCount('journals', 0);

        $passphrase = mb_substr('À travers les collines, Zoé découvre un vieux moulin; près du jardin, Émile dessine quinze oiseaux bleus dans son carnet préféré.', 0, 128);
        $this->assertSame(128, mb_strlen($passphrase));
        $this->assertGreaterThan(128, strlen($passphrase));
        $this->postJson('/api/register', $this->registration('too-long@example.invalid', $passphrase.'x'))
            ->assertUnprocessable()->assertJsonPath('errors.password.0',
                'Le mot de passe ne doit pas dépasser 128 caractères.');
        $this->postJson('/api/register', $this->registration('long-phrase@example.invalid', $passphrase))->assertCreated();
        $this->assertDatabaseCount('users', 1);
    }

    public function test_registration_preserves_unique_email_case_insensitively(): void
    {
        $this->postJson('/api/register', $this->registration('Example@Example.invalid'))->assertCreated();
        $this->postJson('/api/register', $this->registration('example@example.invalid'))
            ->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->assertSame(1, User::count());
    }

    public function test_argon2id_keeps_long_and_unicode_suffixes_significant(): void
    {
        foreach ([
            ['long@example.invalid', str_repeat('A', 79).'X', str_repeat('A', 79).'Y'],
            ['unicode@example.invalid', str_repeat('é', 70).'Ω', str_repeat('é', 70).'Ψ'],
        ] as [$email, $password, $incorrect]) {
            $registered = $this->postJson('/api/register', $this->registration($email, $password))
                ->assertCreated()->json();
            $stored = User::findOrFail($registered['id'])->getAuthPassword();
            $this->assertSame('argon2id', password_get_info($stored)['algoName']);
            $this->assertTrue(Hash::driver('argon2id')->check($password, $stored));
            $this->assertFalse(Hash::driver('argon2id')->check($incorrect, $stored));

            $this->postJson('/api/logout')->assertNoContent();
            $this->postJson('/api/login', ['email' => $email, 'password' => $incorrect])
                ->assertUnprocessable()->assertJsonPath('message', 'Adresse e-mail ou mot de passe incorrect.');
            $this->postJson('/api/login', ['email' => $email, 'password' => $password])
                ->assertOk()->assertJsonPath('id', $registered['id']);
            $this->getJson('/api/user')->assertOk()->assertJsonPath('id', $registered['id']);
        }
    }

    public function test_legacy_bcrypt_user_can_login_without_automatic_rehash(): void
    {
        $legacy = User::factory()->create(['email' => 'legacy@example.invalid']);
        $password = 'passwordpassword';
        $bcrypt = Hash::driver('bcrypt')->make($password);
        DB::table('users')->where('id', $legacy->id)->update(['password' => $bcrypt]);

        $this->postJson('/api/login', ['email' => $legacy->email, 'password' => 'incorrect-password'])
            ->assertUnprocessable()->assertJsonPath('message', 'Adresse e-mail ou mot de passe incorrect.');
        $this->postJson('/api/login', ['email' => $legacy->email, 'password' => $password])
            ->assertOk()->assertJsonPath('id', (string) $legacy->id);
        $this->getJson('/api/user')->assertOk()->assertJsonPath('id', (string) $legacy->id);
        $this->assertTrue(hash_equals($bcrypt, User::findOrFail($legacy->id)->getAuthPassword()));
        $this->assertSame('bcrypt', password_get_info(User::findOrFail($legacy->id)->getAuthPassword())['algoName']);

        $this->postJson('/api/logout')->assertNoContent();
        $this->getJson('/api/user')->assertUnauthorized();
    }

    public function test_bcrypt_does_not_accept_a_changed_suffix_beyond_72_bytes(): void
    {
        $legacy = User::factory()->create(['email' => 'old-long@example.invalid']);
        $password = str_repeat('P', 72).'X';
        DB::table('users')->where('id', $legacy->id)->update([
            'password' => Hash::driver('bcrypt')->make($password),
        ]);
        $this->postJson('/api/login', [
            'email' => $legacy->email, 'password' => str_repeat('P', 72).'Y',
        ])->assertUnprocessable();
        $this->getJson('/api/user')->assertUnauthorized();
    }

    public function test_login_bounds_input_without_applying_registration_password_rules(): void
    {
        $this->postJson('/api/login', [
            'email' => str_repeat('a', 244).'@example.com', 'password' => 'legacy-password',
        ])->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->postJson('/api/login', [
            'email' => 'bounded@example.invalid', 'password' => str_repeat('é', 4097),
        ])->assertUnprocessable()->assertJsonValidationErrors('password');

        // A pre-existing Argon2id password may exceed today's registration maximum.
        $password = 'Ancienne phrase de passe '.str_repeat('é', 130);
        $user = User::factory()->create([
            'email' => 'long-legacy@example.invalid',
            'password' => Hash::driver('argon2id')->make($password),
        ]);
        $this->postJson('/api/login', ['email' => $user->email, 'password' => $password])
            ->assertOk()->assertJsonPath('id', (string) $user->id);
    }

    public function test_unknown_and_incorrect_credentials_use_the_same_laravel_timebox(): void
    {
        $user = User::factory()->create(['email' => 'known@example.invalid']);
        $this->partialMock(Timebox::class, function ($mock): void {
            $mock->shouldReceive('call')->twice()
                ->withArgs(fn ($callback, $duration) => is_callable($callback) && $duration === 200000)
                ->passthru();
        });
        foreach ([$user->email, 'unknown@example.invalid'] as $email) {
            $this->postJson('/api/login', ['email' => $email, 'password' => 'incorrect-password'])
                ->assertUnprocessable()->assertExactJson([
                    'message' => 'Adresse e-mail ou mot de passe incorrect.',
                ]);
        }
        $this->getJson('/api/user')->assertUnauthorized();
    }

    public function test_stale_expected_user_cannot_read_mutate_or_log_out_the_current_session(): void
    {
        $first = $this->postJson('/api/register', $this->registration('tab-a@example.invalid'))
            ->assertCreated()->json();
        $this->postJson('/api/logout')->assertNoContent();
        $second = $this->postJson('/api/register', $this->registration('tab-b@example.invalid'))
            ->assertCreated()->json();
        $this->withHeader('X-Konta-Expected-User', $first['id']);

        foreach (['/api/registre', '/api/comptes', '/api/journaux', '/api/ecritures', '/api/declarations-tva'] as $path) {
            $this->getJson($path)->assertStatus(409)->assertJsonPath('code', 'SESSION_CHANGED');
        }
        $this->patchJson('/api/user', ['nom' => 'Stale modification'])
            ->assertStatus(409)->assertJsonPath('code', 'SESSION_CHANGED');
        $this->postJson('/api/comptes', ['numeroCompte' => '8899', 'libelleCompte' => 'Stale account'])
            ->assertStatus(409)->assertJsonPath('code', 'SESSION_CHANGED');
        $this->postJson('/api/declarations-tva', [
            'periodeDebut' => '2026-12-01', 'periodeFin' => '2026-12-31',
            'tvaFactureeAttendueCentimes' => 0, 'tvaRecuperableAttendueCentimes' => 0,
        ])->assertStatus(409)->assertJsonPath('code', 'SESSION_CHANGED');
        $this->postJson('/api/logout')->assertStatus(409)->assertJsonPath('code', 'SESSION_CHANGED');

        // Session discovery deliberately ignores the stale owner header.
        $this->getJson('/api/user')->assertOk()->assertJsonPath('id', $second['id']);
        $this->assertDatabaseHas('users', ['id' => $second['id'], 'name' => 'Synthetic Student']);
        $this->assertDatabaseMissing('accounts', ['numero_compte' => '8899']);
        $this->assertDatabaseCount('vat_snapshots', 0);
        $this->assertDatabaseCount('accounts', 20);
        $this->assertDatabaseCount('journals', 10);

        $this->withHeader('X-Konta-Expected-User', $second['id']);
        $this->getJson('/api/registre')->assertOk()->assertJsonPath('utilisateurId', $second['id']);
        $this->postJson('/api/logout')->assertNoContent();
        $this->getJson('/api/user')->assertUnauthorized();
    }

    public function test_login_failure_limit_uses_normalized_identity_and_expires(): void
    {
        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->postJson('/api/login', [
                'email' => $attempt % 2 ? 'UNKNOWN@example.invalid' : 'unknown@example.invalid',
                'password' => 'incorrect-password',
            ])->assertUnprocessable()->assertJsonPath('message', 'Adresse e-mail ou mot de passe incorrect.');
        }
        $this->postJson('/api/login', [
            'email' => 'unknown@example.invalid', 'password' => 'incorrect-password',
        ])->assertStatus(429)->assertHeader('Retry-After');

        $this->travel(61)->seconds();
        $this->postJson('/api/login', [
            'email' => 'unknown@example.invalid', 'password' => 'incorrect-password',
        ])->assertUnprocessable();
    }

    public function test_registration_limit_counts_invalid_requests(): void
    {
        for ($attempt = 0; $attempt < 3; $attempt++) {
            $this->postJson('/api/register', ['email' => 'invalid@example.invalid'])
                ->assertUnprocessable();
        }
        $this->postJson('/api/register', $this->registration('limited@example.invalid'))
            ->assertStatus(429)->assertHeader('Retry-After');
        $this->assertSame(0, User::count());
    }

    public function test_login_has_a_broader_ip_limit(): void
    {
        for ($attempt = 0; $attempt < 30; $attempt++) {
            $this->postJson('/api/login', [
                'email' => 'unknown'.$attempt.'@example.invalid',
                'password' => 'incorrect-password',
            ])->assertUnprocessable();
        }
        $this->postJson('/api/login', [
            'email' => 'next@example.invalid', 'password' => 'incorrect-password',
        ])->assertStatus(429)->assertHeader('Retry-After');
    }
}
