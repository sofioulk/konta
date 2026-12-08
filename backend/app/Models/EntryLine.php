<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EntryLine extends Model
{
    public $timestamps = false;

    protected $fillable = ['account_id', 'debit_centimes', 'credit_centimes'];

    public function entry(): BelongsTo
    {
        return $this->belongsTo(Entry::class);
    }

    public function account(): BelongsTo
    {
        return $this->belongsTo(Account::class);
    }
}
