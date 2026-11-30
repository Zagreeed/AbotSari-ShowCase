<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

class PaymentAdjustmentEvidence extends Model
{
    use HasFactory;

    protected $table = 'payment_adjustment_evidence';

    protected $fillable = ['payment_adjustment_id', 'submitted_by_user_id', 'private_file_id', 'submitted_at'];

    protected function casts(): array
    {
        return ['submitted_at' => 'datetime'];
    }

    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('Payment adjustment evidence is immutable.'));
        static::deleting(fn () => throw new LogicException('Payment adjustment evidence is immutable.'));
    }

    public function adjustment(): BelongsTo
    {
        return $this->belongsTo(PaymentAdjustment::class, 'payment_adjustment_id');
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by_user_id');
    }

    public function privateFile(): BelongsTo
    {
        return $this->belongsTo(PrivateFile::class);
    }
}
