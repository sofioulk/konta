<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Models\User;
use App\Support\AccountClassification;
use App\Support\AccountingDto;
use App\Support\AccountingRules;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

class AccountController extends Controller
{
    public function index(Request $request)
    {
        return Account::where('user_id', $request->user()->id)
            ->orderBy('numero_compte')
            ->get()
            ->map(fn (Account $account) => AccountingDto::accountForRead($account));
    }

    public function store(Request $request)
    {
        $account = DB::transaction(function () use ($request) {
            $this->lockOwner($request);
            $data = $this->validated($request);
            return Account::create($this->columns($data, $request->user()->id));
        });

        return response()->json(AccountingDto::account($account), 201);
    }

    public function update(Request $request, string $account)
    {
        abort_unless(AccountingRules::isCanonicalId($account), 404);
        $model = DB::transaction(function () use ($request, $account) {
            $this->lockOwner($request);
            $model = $this->owned($request, $account);
            $data = $this->validated($request, $model->id);
            $numberChanged = $model->numero_compte !== $data['numeroCompte'];
            $labelChanged = $model->libelle_compte !== $data['libelleCompte'];

            abort_if($numberChanged && $this->protectedRoot($model), 409, 'Ce compte TVA ne peut pas être renuméroté.');
            if ($numberChanged || $labelChanged) {
                abort_if($this->hasValidatedUsage($model), 409, 'Un compte lié à une écriture validée est immuable.');
            }
            abort_if($numberChanged && $model->entryLines()->exists(), 409, 'Un compte utilisé ne peut pas être renuméroté.');

            if ($numberChanged || $labelChanged) {
                $model->update($this->columns($data, $request->user()->id));
            }
            return $model;
        });

        return AccountingDto::accountForRead($model);
    }

    public function destroy(Request $request, string $account)
    {
        abort_unless(AccountingRules::isCanonicalId($account), 404);
        try {
            return DB::transaction(function () use ($request, $account) {
                $this->lockOwner($request);
                $model = $this->owned($request, $account);
                abort_if($this->protectedRoot($model), 409, 'Ce compte TVA ne peut pas être supprimé.');
                abort_if($model->entryLines()->exists(), 409, 'Un compte utilisé ne peut pas être supprimé.');
                $model->delete();
                return response()->noContent();
            });
        } catch (QueryException $exception) {
            if (in_array($exception->errorInfo[1] ?? null, [1451, 19], true)) {
                return response()->json(['message' => 'Un compte utilisé ne peut pas être supprimé.'], 409);
            }
            throw $exception;
        }
    }

    private function lockOwner(Request $request): void
    {
        User::whereKey($request->user()->id)->lockForUpdate()->firstOrFail();
    }

    private function owned(Request $request, string $id): Account
    {
        return Account::where('user_id', $request->user()->id)
            ->whereKey($id)
            ->lockForUpdate()
            ->firstOrFail();
    }

    private function validated(Request $request, ?int $except = null): array
    {
        if (is_string($request->input('libelleCompte'))) {
            $request->merge(['libelleCompte' => trim($request->input('libelleCompte'))]);
        }

        $validator = Validator::make($request->all(), [
            'numeroCompte' => [
                'required',
                'string',
                'regex:/^[1-8][0-9]{3,9}$/D',
                Rule::unique('accounts', 'numero_compte')->where('user_id', $request->user()->id)->ignore($except),
            ],
            'libelleCompte' => ['required', 'string', 'max:255'],
        ]);
        $validator->after(function ($validator) use ($request) {
            foreach (array_diff(array_keys($request->all()), array_keys($validator->getRules())) as $field) {
                $validator->addFailure($field, 'Missing');
            }
        });
        return $validator->validate();
    }

    private function columns(array $data, int $userId): array
    {
        return [
            'user_id' => $userId,
            'numero_compte' => $data['numeroCompte'],
            'libelle_compte' => $data['libelleCompte'],
            'type_compte' => AccountClassification::forNumber($data['numeroCompte']),
        ];
    }

    private function protectedRoot(Account $account): bool
    {
        return in_array($account->numero_compte, ['3455', '4455'], true);
    }

    private function hasValidatedUsage(Account $account): bool
    {
        return DB::table('entry_lines')
            ->join('entries', 'entries.id', '=', 'entry_lines.entry_id')
            ->where('entry_lines.account_id', $account->id)
            ->whereNotNull('entries.validated_at')
            ->exists();
    }
}
