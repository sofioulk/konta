<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class VatSnapshot extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'user_id',
        'periode_debut',
        'periode_fin',
        'tva_collectee_centimes',
        'tva_deductible_centimes',
        'montant_net_centimes',
        'date_generation',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    protected function casts(): array
    {
        return ['date_generation' => 'datetime'];
    }
}
