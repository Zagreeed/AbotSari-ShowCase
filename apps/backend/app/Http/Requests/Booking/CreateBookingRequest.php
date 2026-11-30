<?php

namespace App\Http\Requests\Booking;

use App\Data\Booking\CreateBookingData;
use App\Enums\BookingType;
use App\Enums\ParcelContentCategory;
use App\Enums\ParcelSize;
use App\Enums\PaymentMethod;
use App\Http\Requests\Booking\Concerns\InteractsWithCodFunding;
use App\Http\Requests\Booking\Concerns\InteractsWithExpectedArrival;
use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use App\Support\Money;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\IgnoreParam;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

#[IgnoreParam('Idempotency-Key', 'body')]
#[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
class CreateBookingRequest extends FormRequest
{
    use InteractsWithCodFunding, InteractsWithExpectedArrival, RequiresIdempotencyKey;

    public function authorize(): bool
    {
        return $this->user()?->shopperProfile !== null;
    }

    protected function prepareForValidation(): void
    {
        $clean = fn (mixed $value): mixed => is_string($value)
            ? trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $value) ?? '')
            : $value;
        $parcels = is_array($this->input('parcels')) ? $this->input('parcels') : [];
        foreach ($parcels as &$parcel) {
            if (! is_array($parcel)) {
                continue;
            }
            foreach (['courier_name', 'tracking_number', 'description'] as $field) {
                if (array_key_exists($field, $parcel)) {
                    $parcel[$field] = $clean($parcel[$field]);
                }
            }
            if (isset($parcel['size_category']) && is_string($parcel['size_category'])) {
                $parcel['size_category'] = strtolower($clean($parcel['size_category']));
            }
        }
        unset($parcel);
        foreach (['booking_type', 'service_fee_payment_method'] as $field) {
            if (is_string($this->input($field))) {
                $this->merge([$field => strtolower($clean($this->input($field)))]);
            }
        }
        $this->merge(['notes' => $clean($this->input('notes')), 'terms_version' => $clean($this->input('terms_version')), 'parcels' => $this->normalizeCodFunding($parcels)]);
        $this->mergeIdempotencyKey();
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $preScheduled = $this->input('booking_type') === BookingType::PreScheduled->value;

        return [
            'Idempotency-Key' => $this->idempotencyRules(),
            'store_id' => ['required', 'integer', 'exists:stores,id'],
            'booking_type' => ['required', Rule::enum(BookingType::class)],
            'service_fee_payment_method' => ['required', Rule::enum(PaymentMethod::class)],
            'notes' => ['nullable', 'string', 'max:2000'],
            'terms_version' => ['required', Rule::in([(string) config('booking.terms_version')])],
            'parcels' => ['required', 'array', 'list', 'min:1', 'max:5'],
            'parcels.*' => ['required', 'array'],
            'parcels.*.courier_name' => ['sometimes', 'nullable', 'string', 'max:100'],
            'parcels.*.tracking_number' => ['sometimes', 'nullable', 'string', 'max:100'],
            'parcels.*.description' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'parcels.*.size_category' => ['required', Rule::enum(ParcelSize::class)],
            'parcels.*.content_category' => ['required', Rule::enum(ParcelContentCategory::class)],
            'parcels.*.is_cod' => ['required', 'boolean:strict'],
            'parcels.*.cod_amount' => ['nullable', 'decimal:0,2', 'multiple_of:1', 'gt:0', 'max:999999999.99'],
            'parcels.*.deferred_cod_requested' => ['sometimes', 'boolean:strict'],
            ...$this->codFundingRules(),
            ...$this->expectedArrivalRules($preScheduled),
        ];
    }

    /** @return array<int, callable(Validator): void> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            $this->validateServiceFeeMethod($validator);
            $allowedTop = ['Idempotency-Key', 'store_id', 'booking_type', 'service_fee_payment_method', 'notes', 'terms_version', 'parcels'];
            foreach (array_diff(array_keys($this->all()), $allowedTop) as $field) {
                $validator->errors()->add($field, 'The selected field is invalid.');
            }
            $allowedParcel = ['courier_name', 'tracking_number', 'description', 'size_category', 'is_cod', 'cod_amount', 'deferred_cod_requested', 'cod_funding', 'content_category', 'expected_from', 'expected_until'];
            foreach ((array) $this->input('parcels', []) as $index => $parcel) {
                if (! is_array($parcel)) {
                    continue;
                }
                if (($parcel['is_cod'] ?? null) === true && ! isset($parcel['cod_amount'])) {
                    $validator->errors()->add("parcels.{$index}.cod_amount", 'The COD amount is required when the parcel is COD.');
                }
                if (($parcel['is_cod'] ?? null) === false && isset($parcel['cod_amount'])) {
                    $validator->errors()->add("parcels.{$index}.cod_amount", 'The COD amount is prohibited when the parcel is not COD.');
                }
                // The deferred booking-type/COD rule lives in validateCodFunding(), shared with
                // BookingQuoteRequest so both boundaries answer with one identical message.
                $this->validateCodFunding($validator, $index, $parcel);
                $this->validateExpectedArrivalWindow($validator, $index, $parcel);
                foreach (array_diff(array_keys($parcel), $allowedParcel) as $field) {
                    $validator->errors()->add("parcels.{$index}.{$field}", 'The selected parcel field is invalid.');
                }
            }
        }];
    }

    public function toData(): CreateBookingData
    {
        $data = $this->validated();
        $parcels = array_map(fn (array $parcel): array => [
            'courier_name' => $parcel['courier_name'] ?? null,
            'tracking_number' => $parcel['tracking_number'] ?? null,
            'description' => $parcel['description'] ?? null,
            'size_category' => ParcelSize::from($parcel['size_category']),
            'content_category' => ParcelContentCategory::from($parcel['content_category']),
            'is_cod' => (bool) $parcel['is_cod'],
            'cod_amount' => $this->money($parcel['cod_amount'] ?? '0'),
            'deferred_cod_requested' => (bool) ($parcel['deferred_cod_requested'] ?? false),
            ...$this->canonicalFunding($parcel),
            'expected_from' => $parcel['expected_from'] ?? null,
            'expected_until' => $parcel['expected_until'] ?? null,
        ], $data['parcels']);

        return new CreateBookingData(
            storeId: (int) $data['store_id'],
            bookingType: BookingType::from($data['booking_type']),
            paymentMethod: PaymentMethod::from($data['service_fee_payment_method']),
            parcels: $parcels,
            notes: $data['notes'] ?? null,
            termsVersion: $data['terms_version'],
            idempotencyKey: $this->idempotencyKey(),
        );
    }

    private function money(mixed $value): string
    {
        return Money::formatCents(Money::toCents((string) $value));
    }
}
