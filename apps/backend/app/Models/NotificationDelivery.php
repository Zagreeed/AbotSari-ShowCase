<?php

namespace App\Models;

use App\Enums\DeliveryStatus;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NotificationDelivery extends Model
{
    use HasFactory;

    protected $fillable = ['notification_id', 'device_id', 'channel', 'status', 'attempts', 'last_error', 'next_attempt_at', 'sent_at'];

    protected function casts(): array
    {
        return ['status' => DeliveryStatus::class, 'next_attempt_at' => 'datetime', 'sent_at' => 'datetime'];
    }

    public function notification(): BelongsTo
    {
        return $this->belongsTo(Notification::class);
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(Device::class);
    }
}
