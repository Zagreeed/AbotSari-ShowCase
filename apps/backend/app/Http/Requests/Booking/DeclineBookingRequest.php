<?php

namespace App\Http\Requests\Booking;

use App\Enums\BookingType;
use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use App\Models\Booking;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\IgnoreParam;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

#[IgnoreParam('Idempotency-Key', 'body')]
#[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
final class DeclineBookingRequest extends FormRequest
{
    use RequiresIdempotencyKey;

    public function authorize(): bool
    {
        return $this->user()?->storeOwnerProfile !== null;
    }

    protected function prepareForValidation(): void
    {
        $reason = is_string($this->input('reason')) ? trim(preg_replace('/[\x00-\x1F\x7F]/u', '', $this->input('reason')) ?? '') : $this->input('reason');
        $this->merge(['reason' => $reason]);
        $this->mergeIdempotencyKey();
    }

    public function rules(): array
    {
        $bookingType = $this->ownedBookingType();

        return [
            'Idempotency-Key' => $this->idempotencyRules(),
            'reason' => ['required', 'string', 'min:3', 'max:500'],
            'booking_qr' => [
                'nullable',
                Rule::requiredIf($bookingType === BookingType::WalkIn),
                Rule::prohibitedIf($bookingType !== null && $bookingType !== BookingType::WalkIn),
                'string',
                'max:255',
            ],
        ];
    }

    private function ownedBookingType(): ?BookingType
    {
        $ownerId = $this->user()?->storeOwnerProfile?->id;
        if (! $ownerId) {
            return null;
        }

        $type = Booking::query()
            ->whereKey((int) $this->route('booking'))
            ->whereHas('store', fn ($stores) => $stores->where('store_owner_profile_id', $ownerId))
            ->value('booking_type');

        return $type instanceof BookingType ? $type : BookingType::tryFrom((string) $type);
    }
}
