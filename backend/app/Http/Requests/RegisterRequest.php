<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class RegisterRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        // Refuse sessionless requests before normalization or the unique-email query.
        abort_unless($this->hasSession(), 403, 'Une session de navigateur est requise.');

        if (is_string($this->input('email'))) {
            $this->merge(['email' => Str::lower(trim($this->input('email')))]);
        }
    }

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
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
        ];
    }

    public function messages(): array
    {
        return [
            'email.unique' => 'Cette adresse e-mail est déjà utilisée.',
            'password.confirmed' => 'Les mots de passe ne correspondent pas.',
            'password.min' => 'Le mot de passe doit contenir au moins 15 caractères.',
            'password.max' => 'Le mot de passe ne doit pas dépasser 128 caractères.',
        ];
    }
}
