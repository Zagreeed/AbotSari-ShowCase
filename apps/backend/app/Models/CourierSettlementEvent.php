<?php

namespace App\Models;

use App\Enums\CourierSettlementEventType;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

class CourierSettlementEvent extends Model
{
    protected $fillable = ['courier_settlement_id', 'event_type', 'actor_user_id', 'reason', 'private_file_id', 'occurred_at'];

    protected function casts(): array
    {
        return ['event_type' => CourierSettlementEventType::class, 'occurred_at' => 'datetime'];
    }

    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('Courier settlement events are immutable.'));
        static::deleting(fn () => throw new LogicException('Courier settlement events are append-only.'));
    }

    public function settlement(): BelongsTo
    {
        return $this->belongsTo(CourierSettlement::class, 'courier_settlement_id');
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_user_id');
    }

    public function evidenceFile(): BelongsTo
    {
        return $this->belongsTo(PrivateFile::class, 'private_file_id');
    }
}
