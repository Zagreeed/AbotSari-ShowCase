<?php

namespace App\Models;

use App\Enums\OutboxStatus;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class OutboxEvent extends Model
{
    use HasFactory;

    protected $fillable = ['aggregate_type', 'aggregate_id', 'event_type', 'deduplication_key', 'payload', 'status', 'attempts', 'available_at', 'processing_started_at', 'processed_at', 'dead_lettered_at', 'last_error'];

    protected function casts(): array
    {
        return ['payload' => 'array', 'status' => OutboxStatus::class, 'available_at' => 'datetime', 'processing_started_at' => 'datetime', 'processed_at' => 'datetime', 'dead_lettered_at' => 'datetime'];
    }
}
