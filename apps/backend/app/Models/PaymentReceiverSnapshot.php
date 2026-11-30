<?php

namespace App\Models;

use App\Enums\PaymentMethod;
use Database\Factories\PaymentReceiverSnapshotFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PaymentReceiverSnapshot extends Model
{
    /** @use HasFactory<PaymentReceiverSnapshotFactory> */
    use HasFactory;

    protected $fillable = ['booking_id', 'provider', 'account_identifier', 'masked_identifier', 'payment_instructions', 'private_qr_file_id'];

    protected $hidden = ['account_identifier', 'payment_instructions', 'private_qr_file_id'];

    protected function casts(): array
    {
        return ['provider' => PaymentMethod::class, 'account_identifier' => 'encrypted', 'payment_instructions' => 'encrypted'];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function privateQrFile(): BelongsTo
    {
        return $this->belongsTo(PrivateFile::class, 'private_qr_file_id');
    }
}
