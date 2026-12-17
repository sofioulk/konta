<?php

namespace App\Http\Requests;

use App\Support\AccountingRules;
use DateTimeImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreVatSnapshotRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function validationData(): array
    {
        // Query parameters and form data must not stand in for native JSON integers.
        return $this->isJson() ? $this->json()->all() : [];
    }

    public function rules(): array
    {
        $dateRules = ['bail', 'present', 'required', 'string', 'date_format:Y-m-d', 'after_or_equal:1900-01-01', 'before_or_equal:2099-12-31'];
        $amountRules = ['bail', 'present', 'required', 'integer:strict', 'min:'.(-AccountingRules::MAX), 'max:'.AccountingRules::MAX];

        return [
            'periodeDebut' => $dateRules,
            'periodeFin' => $dateRules,
            'tvaFactureeAttendueCentimes' => $amountRules,
            'tvaRecuperableAttendueCentimes' => $amountRules,
        ];
    }

    public function messages(): array
    {
        $dateMessage = 'La date doit être une date valide au format AAAA-MM-JJ, entre 1900 et 2099.';
        $amountMessage = 'Le montant attendu doit être un entier JSON signé exact dans la limite monétaire autorisée.';

        return [
            'present' => __('validation.required'),
            'periodeDebut' => $dateMessage,
            'periodeFin' => $dateMessage,
            'tvaFactureeAttendueCentimes' => $amountMessage,
            'tvaRecuperableAttendueCentimes' => $amountMessage,
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $data = $this->validationData();
        $validator->after(function (Validator $validator) use ($data): void {
            foreach (array_diff(array_keys($data), array_keys($validator->getRules())) as $key) {
                $validator->errors()->add($key, 'Ce champ est géré par le serveur ou n’est pas pris en charge.');
            }
            if ($validator->errors()->hasAny(['periodeDebut', 'periodeFin'])) {
                return;
            }

            $start = DateTimeImmutable::createFromFormat('!Y-m-d', $data['periodeDebut']);
            if ($start->format('d') !== '01' || $data['periodeFin'] !== $start->format('Y-m-t')) {
                $validator->errors()->add('periodeFin', 'La période doit couvrir exactement un mois civil complet.');
            }
        });
    }
}
