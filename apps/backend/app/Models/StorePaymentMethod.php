<?php

namespace App\Models;

use App\Enums\PaymentMethod;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StorePaymentMethod extends Model
{
    use HasFactory;

    protected $fillable = ['store_id', 'method', 'is_enabled', 'account_identifier', 'instructions'];

    protected $hidden = ['account_identifier', 'instructions'];

    protected function casts(): array
    {
        return ['method' => PaymentMethod::class, 'is_enabled' => 'boolean', 'account_identifier' => 'encrypted', 'instructions' => 'encrypted'];
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }
}
