<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

class PaymentDisputeEvidence extends Model
{
    use HasFactory;

    protected $table = 'payment_dispute_evidence';

    protected $fillable = ['payment_dispute_id', 'submitted_by_user_id', 'private_file_id', 'submitted_at'];

    protected function casts(): array
    {
        return ['submitted_at' => 'datetime'];
    }

    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('Payment dispute evidence is immutable.'));
        static::deleting(fn () => throw new LogicException('Payment dispute evidence is immutable.'));
    }

    public function dispute(): BelongsTo
    {
        return $this->belongsTo(PaymentDispute::class, 'payment_dispute_id');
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
