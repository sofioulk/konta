<?php

namespace App\Models;

use App\Support\AccountingRules;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Entry extends Model
{
    protected $fillable = ['journal_id', 'date_ecriture', 'libelle_ecriture', 'reference_piece', 'date_piece'];

    protected function casts(): array
    {
        return ['validated_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function journal(): BelongsTo
    {
        return $this->belongsTo(Journal::class);
    }

    public function lines(): HasMany
    {
        return $this->hasMany(EntryLine::class)->orderBy('ordre');
    }

    public function original(): BelongsTo
    {
        return $this->belongsTo(self::class, 'contrepassation_de_id');
    }

    public function reversal(): HasOne
    {
        return $this->hasOne(self::class, 'contrepassation_de_id');
    }

    public function hasValidNumber(): bool
    {
        $number = AccountingRules::storedAmount($this->numero_ecriture);

        return $number !== null && $number > 0;
    }
}
