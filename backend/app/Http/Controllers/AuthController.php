<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Support\InitialLedger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class AuthController extends Controller
{
    public function register(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')],
            'password' => ['required', 'string', 'min:6', 'confirmed'],
        ]);
        $user = DB::transaction(function () use ($data) {
            $user = User::create($data);
            InitialLedger::seed($user);

            return $user;
        });

        Auth::guard('web')->login($user);
        $request->session()->regenerate();

        return response()->json($this->profile($user), 201);
    }

    public function login(Request $request)
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        if (!Auth::guard('web')->attempt($data)) {
            return response()->json(['message' => 'Adresse e-mail ou mot de passe incorrect.'], 422);
        }

        $request->session()->regenerate();

        return $this->profile($request->user());
    }

    public function logout(Request $request)
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }

    public function user(Request $request)
    {
        return $this->profile($request->user());
    }

    public function update(Request $request)
    {
        $data = $request->validate([
            'nom' => ['required', 'string', 'min:2', 'max:255'],
            'email' => [
                'required', 'email', 'max:255',
                Rule::unique('users', 'email')->ignore($request->user()->id),
            ],
        ]);

        $request->user()->update(['name' => $data['nom'], 'email' => $data['email']]);

        return $this->profile($request->user());
    }

    private function profile(User $user): array
    {
        return [
            'id' => $user->id,
            'nom' => $user->name,
            'email' => $user->email,
        ];
    }
}
