<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\ValidationException;

class UpdateProfileRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        // Keep this error first, including when email is explicitly null.
        if ($this->exists('email')) {
            throw ValidationException::withMessages(['email' => 'L’adresse e-mail ne peut pas être modifiée ici.']);
        }
    }

    public function authorize(): bool
    {
        // Authentication and expected-user authorization remain in route middleware.
        return true;
    }

    public function rules(): array
    {
        return [
            'nom' => ['sometimes', 'required', 'string', 'min:2', 'max:255'],
            'nomEntreprise' => ['sometimes', 'nullable', 'string', 'max:255'],
        ];
    }
}
