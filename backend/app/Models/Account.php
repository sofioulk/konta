<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Account extends Model
{
    public $timestamps = false;

    protected $fillable = ['user_id', 'numero_compte', 'libelle_compte', 'type_compte'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function entryLines(): HasMany
    {
        return $this->hasMany(EntryLine::class);
    }
}
