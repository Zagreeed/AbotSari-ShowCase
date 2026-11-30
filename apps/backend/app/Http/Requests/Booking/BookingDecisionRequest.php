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
final class BookingDecisionRequest extends FormRequest
{
    use RequiresIdempotencyKey;

    public function authorize(): bool
    {
        return $this->user()?->storeOwnerProfile !== null;
    }

    protected function prepareForValidation(): void
    {
        $this->mergeIdempotencyKey();
    }

    public function rules(): array
    {
        $bookingType = $this->ownedBookingType();

        return [
            'Idempotency-Key' => $this->idempotencyRules(),
            'booking_qr' => [
                'nullable',
                Rule::requiredIf($bookingType?->decisionRequiresBookingQr() === true),
                Rule::prohibitedIf($bookingType?->decisionRequiresBookingQr() === false),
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
