<?php

namespace App\Models;

use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Rating extends Model
{
    use HasFactory;

    protected $fillable = ['booking_id', 'shopper_profile_id', 'store_id', 'score', 'comment', 'is_visible'];

    protected function casts(): array
    {
        return ['is_visible' => 'boolean'];
    }

    /** The shopper may edit the rating until this moment; after it the rating is final. */
    public function editableUntil(): CarbonInterface
    {
        return $this->created_at->copy()->addDays((int) config('commercial.ratings.edit_days'));
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function shopper(): BelongsTo
    {
        return $this->belongsTo(ShopperProfile::class, 'shopper_profile_id');
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }
}
