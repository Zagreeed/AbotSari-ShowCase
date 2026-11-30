<?php

namespace App\Actions\Rating;

use App\Enums\BookingStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\Rating;
use App\Models\User;
use App\Services\AuditRecorder;
use Illuminate\Support\Facades\DB;

final class SaveRating
{
    public function __construct(private readonly AuditRecorder $audit) {}

    /** @param array{score: int, comment?: string|null} $data */
    public function create(User $actor, Booking $booking, array $data): Rating
    {
        return DB::transaction(function () use ($actor, $booking, $data): Rating {
            $locked = Booking::query()->lockForUpdate()->findOrFail($booking->id);
            if ($locked->status !== BookingStatus::Completed) {
                throw new BusinessRuleException('RATING_BOOKING_INCOMPLETE', 'Only completed bookings may be rated.', 409);
            }
            if ($locked->rating()->exists()) {
                throw new BusinessRuleException('RATING_ALREADY_EXISTS', 'This booking already has a rating.', 409);
            }
            $rating = $locked->rating()->create([
                'shopper_profile_id' => $actor->shopperProfile->id,
                'store_id' => $locked->store_id,
                'score' => $data['score'],
                'comment' => $data['comment'] ?? null,
            ]);
            $this->audit->record($actor, $rating, 'rating.created', metadata: ['score' => $rating->score, 'comment' => $rating->comment]);

            return $rating;
        });
    }

    /** @param array{score: int, comment?: string|null} $data */
    public function update(User $actor, Booking $booking, array $data): Rating
    {
        return DB::transaction(function () use ($actor, $booking, $data): Rating {
            $rating = Rating::query()->where('booking_id', $booking->id)->lockForUpdate()->first();
            if ($rating === null) {
                throw new BusinessRuleException('RATING_NOT_FOUND', 'This booking has no rating to edit.', 404);
            }
            if ($rating->editableUntil()->isPast()) {
                throw new BusinessRuleException('RATING_EDIT_WINDOW_EXPIRED', 'The seven-day rating edit window has expired.', 409);
            }
            $before = $rating->only(['score', 'comment']);
            $rating->update(['score' => $data['score'], 'comment' => $data['comment'] ?? null]);
            $this->audit->record($actor, $rating, 'rating.updated', metadata: ['before' => $before, 'after' => $rating->only(['score', 'comment'])]);

            return $rating;
        });
    }
}
