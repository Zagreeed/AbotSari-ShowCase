<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class CreditPlan extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = ['code', 'name', 'parcel_credits', 'price', 'currency', 'is_active'];

    protected function casts(): array
    {
        return ['price' => 'decimal:2', 'is_active' => 'boolean'];
    }

    public function purchases(): HasMany
    {
        return $this->hasMany(StoreCreditPurchase::class);
    }
}
