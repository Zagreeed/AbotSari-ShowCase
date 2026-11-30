<?php

namespace App\Models;

use App\Enums\ParcelIssueType;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

/** A delivery problem a Store Owner reported for review. It records evidence only; it never changes custody. */
class ParcelIssue extends Model
{
    protected $fillable = ['parcel_id', 'booking_id', 'store_id', 'reported_by_user_id', 'type', 'presented_reference', 'details', 'evidence_file_id'];

    protected function casts(): array
    {
        return ['type' => ParcelIssueType::class];
    }

    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('Parcel issue reports are immutable.'));
        static::deleting(fn () => throw new LogicException('Parcel issue reports are append-only.'));
    }

    public function parcel(): BelongsTo
    {
        return $this->belongsTo(Parcel::class);
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }

    public function evidenceFile(): BelongsTo
    {
        return $this->belongsTo(PrivateFile::class, 'evidence_file_id');
    }
}
