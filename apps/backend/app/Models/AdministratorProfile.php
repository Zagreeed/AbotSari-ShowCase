<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class AdministratorProfile extends Model
{
    use HasFactory;

    protected $fillable = ['user_id', 'mfa_required', 'mfa_confirmed_at'];

    protected function casts(): array
    {
        return ['mfa_required' => 'boolean', 'mfa_confirmed_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function reviewedStores(): HasMany
    {
        return $this->hasMany(Store::class, 'reviewed_by_administrator_profile_id');
    }

    public function reviewedDocuments(): HasMany
    {
        return $this->hasMany(StoreDocument::class, 'reviewed_by_administrator_profile_id');
    }

    public function confirmedCreditPurchases(): HasMany
    {
        return $this->hasMany(StoreCreditPurchase::class, 'confirmed_by_administrator_profile_id');
    }
}
