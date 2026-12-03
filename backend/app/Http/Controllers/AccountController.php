<?php

namespace App\Http\Controllers;

use App\Models\Account;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AccountController extends Controller
{
    public function index(Request $request)
    {
        return Account::where('user_id', $request->user()->id)
            ->orderBy('numero_compte')
            ->get()
            ->map(fn (Account $account) => $this->item($account));
    }

    public function store(Request $request)
    {
        $data = $this->validated($request);
        $account = Account::create($this->columns($data, $request->user()->id));

        return response()->json($this->item($account), 201);
    }

    public function update(Request $request, int $account)
    {
        $model = $this->owned($request, $account);
        $data = $this->validated($request, $model->id);
        if ($model->numero_compte !== $data['numeroCompte'] && $model->entryLines()->exists()) {
            throw ValidationException::withMessages(['numeroCompte' => 'Le numéro d’un compte utilisé ne peut pas être modifié.']);
        }

        $model->update($this->columns($data, $request->user()->id));

        return $this->item($model);
    }

    public function destroy(Request $request, int $account)
    {
        $model = $this->owned($request, $account);
        if ($model->entryLines()->exists()) {
            return response()->json(['message' => 'Un compte utilisé ne peut pas être supprimé.'], 409);
        }

        $model->delete();

        return response()->noContent();
    }

    private function owned(Request $request, int $id): Account
    {
        return Account::where('user_id', $request->user()->id)->findOrFail($id);
    }

    private function validated(Request $request, ?int $except = null): array
    {
        return $request->validate([
            'numeroCompte' => [
                'required',
                'regex:/^\d{4,10}$/',
                Rule::unique('accounts', 'numero_compte')->where('user_id', $request->user()->id)->ignore($except),
            ],
            'libelleCompte' => ['required', 'string', 'max:255'],
            'typeCompte' => ['required', Rule::in(['Actif', 'Passif', 'Charges', 'Produits', 'Trésorerie', 'Capitaux'])],
        ]);
    }

    private function columns(array $data, int $userId): array
    {
        return [
            'user_id' => $userId,
            'numero_compte' => $data['numeroCompte'],
            'libelle_compte' => trim($data['libelleCompte']),
            'type_compte' => $data['typeCompte'],
        ];
    }

    private function item(Account $account): array
    {
        return [
            'id' => $account->id,
            'numeroCompte' => $account->numero_compte,
            'libelleCompte' => $account->libelle_compte,
            'typeCompte' => $account->type_compte,
        ];
    }
}
