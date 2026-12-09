<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Support\InitialLedger;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Support\Timebox;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function register(Request $request)
    {
        abort_unless($request->hasSession(), 403, 'Une session de navigateur est requise.');
        $this->normalizeEmail($request);
        $data = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')],
            'password' => ['required', 'string', 'min:15', 'max:128', 'confirmed', function ($attribute, $value, $fail) {
                if (is_string($value) && (in_array(Str::lower($value), [
                    'passwordpassword', 'password123456789', '123456789012345',
                    '12345678901234567890', 'qwertyuiopasdfgh', 'azertyuiopqsdfgh',
                ], true) || preg_match('/^(.{1,4})\1+$/usD', $value) === 1)) {
                    $fail('Ce mot de passe est trop prévisible. Choisissez une phrase de passe moins courante.');
                }
            }],
        ], [
            'email.unique' => 'Cette adresse e-mail est déjà utilisée.',
            'password.confirmed' => 'Les mots de passe ne correspondent pas.',
            'password.min' => 'Le mot de passe doit contenir au moins 15 caractères.',
            'password.max' => 'Le mot de passe ne doit pas dépasser 128 caractères.',
        ]);
        // Request passwords are always plaintext, including strings that resemble hashes.
        $data['password'] = Hash::driver('argon2id')->make($data['password']);
        try {
            $user = DB::transaction(function () use ($data) {
                $user = User::create($data);
                InitialLedger::seed($user);

                return $user;
            });
        } catch (QueryException $exception) {
            $code = $exception->errorInfo[1] ?? null;
            if (($code === 1062 && str_contains($exception->getMessage(), 'users_email_unique'))
                || ($code === 19 && str_contains($exception->getMessage(), 'users.email'))) {
                throw ValidationException::withMessages(['email' => 'Cette adresse e-mail est déjà utilisée.']);
            }
            throw $exception;
        }

        Auth::guard('web')->login($user);
        $request->session()->regenerate();

        return response()->json($this->profile($user), 201);
    }

    public function login(Request $request)
    {
        abort_unless($request->hasSession(), 403, 'Une session de navigateur est requise.');
        $this->normalizeEmail($request);
        $data = $request->validate([
            'email' => ['required', 'email', 'max:255'],
            // Login keeps accepting legacy passwords outside the registration limits.
            'password' => ['required', 'string', 'max:4096'],
        ]);

        $failureKey = 'login-failure:'.hash('sha256', $data['email'].'|'.$request->ip());
        if (RateLimiter::tooManyAttempts($failureKey, 5)) {
            return response()->json(
                ['message' => 'Trop de tentatives. Réessayez plus tard.'],
                429,
                ['Retry-After' => (string) RateLimiter::availableIn($failureKey)],
            );
        }

        $user = User::where('email', $data['email'])->first();
        // Laravel's standard minimum duration avoids an immediate unknown-account response.
        $valid = app(Timebox::class)->call(function () use ($data, $user) {
            $stored = $user?->getAuthPassword();
            $algorithm = is_string($stored) ? password_get_info($stored)['algoName'] : null;

            return match ($algorithm) {
                'argon2id' => Hash::driver('argon2id')->check($data['password'], $stored),
                'bcrypt' => strlen($data['password']) <= 72
                    && Hash::driver('bcrypt')->check($data['password'], $stored),
                default => false,
            };
        }, 200000);

        if (! $valid) {
            RateLimiter::hit($failureKey, 60);

            return response()->json(['message' => 'Adresse e-mail ou mot de passe incorrect.'], 422);
        }

        RateLimiter::clear($failureKey);
        Auth::guard('web')->login($user);
        $request->session()->regenerate();

        return $this->profile($user);
    }

    public function logout(Request $request)
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();
        Auth::forgetGuards();

        return response()->noContent();
    }

    public function user(Request $request)
    {
        return $this->profile($request->user());
    }

    public function update(Request $request)
    {
        if ($request->exists('email')) {
            throw ValidationException::withMessages(['email' => 'L’adresse e-mail ne peut pas être modifiée ici.']);
        }

        $data = $request->validate([
            'nom' => ['sometimes', 'required', 'string', 'min:2', 'max:255'],
            'nomEntreprise' => ['sometimes', 'nullable', 'string', 'max:255'],
        ]);

        $changes = [];
        if (array_key_exists('nom', $data)) {
            $changes['name'] = trim($data['nom']);
        }
        if (array_key_exists('nomEntreprise', $data)) {
            $companyName = trim($data['nomEntreprise'] ?? '');
            $changes['nom_entreprise'] = $companyName === '' ? null : $companyName;
        }
        $request->user()->update($changes);

        return $this->profile($request->user());
    }

    private function profile(User $user): array
    {
        return [
            'id' => (string) $user->getRawOriginal('id'),
            'nom' => $user->name,
            'email' => $user->email,
            'nomEntreprise' => $user->nom_entreprise,
        ];
    }

    private function normalizeEmail(Request $request): void
    {
        if (is_string($request->input('email'))) {
            $request->merge(['email' => Str::lower(trim($request->input('email')))]);
        }
    }
}
