<?php

namespace App\Models;

use Database\Factories\PricingPolicyFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

/**
 * The Administrator pricing policy. Append-only: a change is a new, higher version and the highest
 * version is in force. The hard limits are typo rails, not policy — they are deliberately not
 * editable through the policy itself.
 */
class PricingPolicy extends Model
{
    /** @use HasFactory<PricingPolicyFactory> */
    use HasFactory;

    public const MAX_FEE_CENTS = 20_000;

    public const MAX_RATE_HUNDREDTHS = 1_000;

    public const MAX_WELCOME_CREDITS = 50;

    public const FEE_FIELDS = ['small_fee_min', 'small_fee_max', 'small_fee_default', 'medium_fee_min', 'medium_fee_max', 'medium_fee_default'];

    public const RATE_FIELDS = ['conversion_rate_min', 'conversion_rate_max', 'conversion_rate_default', 'deferred_premium_rate_min', 'deferred_premium_rate_max', 'deferred_premium_rate_default'];

    public const UPDATED_AT = null;

    protected $fillable = [
        'version', 'small_fee_min', 'small_fee_max', 'small_fee_default', 'medium_fee_min', 'medium_fee_max', 'medium_fee_default',
        'conversion_rate_min', 'conversion_rate_max', 'conversion_rate_default', 'deferred_premium_rate_min', 'deferred_premium_rate_max',
        'deferred_premium_rate_default', 'welcome_credits', 'reason', 'actor_user_id', 'stores_adjusted',
    ];

    protected function casts(): array
    {
        return [
            ...array_fill_keys([...self::FEE_FIELDS, ...self::RATE_FIELDS], 'decimal:2'),
            'version' => 'integer',
            'welcome_credits' => 'integer',
            'stores_adjusted' => 'integer',
        ];
    }

    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('Pricing policy versions are immutable.'));
        static::deleting(fn () => throw new LogicException('Pricing policy versions are immutable.'));
    }

    public static function current(): self
    {
        return self::query()->orderByDesc('version')->firstOrFail();
    }

    /**
     * Serializes policy saves against store-settings saves. Locking the "latest" row alone is not
     * enough: a waiter blocked on version N wakes holding N and misses the N+1 committed meanwhile.
     * So the never-changing version 1 is the mutex, and the latest version is then read with a
     * locking (current) read, which sees committed rows on MySQL and TiDB alike.
     *
     * Lock order: users -> idempotency_keys -> this anchor -> store_settings.
     *
     * ponytail: one global mutex serializes every store-settings save; fine at settings-save
     * frequency, shard the anchor per store range if that ever becomes contended.
     */
    public static function lockCurrent(): self
    {
        self::query()->where('version', 1)->lockForUpdate()->firstOrFail();

        return self::query()->orderByDesc('version')->lockForUpdate()->firstOrFail();
    }

    /** @return array{small_parcel_fee: string, medium_parcel_fee: string} */
    public function newStoreSettings(): array
    {
        // Rates stay at their 0 column default: a new store starts with conversion and Deferred COD
        // disabled, and the rate defaults are only the suggestion shown when the owner enables one.
        return ['small_parcel_fee' => $this->small_fee_default, 'medium_parcel_fee' => $this->medium_fee_default];
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_user_id');
    }
}
