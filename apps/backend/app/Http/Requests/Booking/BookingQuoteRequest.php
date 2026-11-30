<?php

namespace App\Http\Requests\Booking;

use App\Enums\BookingType;
use App\Enums\ParcelContentCategory;
use App\Enums\ParcelSize;
use App\Enums\PaymentMethod;
use App\Http\Requests\Booking\Concerns\InteractsWithCodFunding;
use App\Http\Requests\Booking\Concerns\InteractsWithExpectedArrival;
use App\Support\Money;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class BookingQuoteRequest extends FormRequest
{
    use InteractsWithCodFunding, InteractsWithExpectedArrival;

    public function authorize(): bool
    {
        return $this->user()?->shopperProfile !== null;
    }

    protected function prepareForValidation(): void
    {
        foreach (['booking_type', 'service_fee_payment_method'] as $field) {
            if (is_string($this->input($field))) {
                $this->merge([$field => strtolower(trim($this->input($field)))]);
            }
        }
        $parcels = is_array($this->input('parcels')) ? $this->input('parcels') : [];
        foreach ($parcels as &$parcel) {
            if (is_array($parcel) && isset($parcel['size_category']) && is_string($parcel['size_category'])) {
                $parcel['size_category'] = strtolower(trim($parcel['size_category']));
            }
        }
        unset($parcel);
        $this->merge(['parcels' => $this->normalizeCodFunding($parcels)]);
    }

    public function rules(): array
    {
        $preScheduled = $this->input('booking_type') === BookingType::PreScheduled->value;

        return [
            'booking_type' => ['required', Rule::enum(BookingType::class)],
            'service_fee_payment_method' => ['required', Rule::enum(PaymentMethod::class)],
            'parcels' => ['required', 'array', 'min:1', 'max:5'],
            'parcels.*' => ['required', 'array'],
            'parcels.*.size_category' => ['required', Rule::enum(ParcelSize::class)],
            // Content does not change the price, so a quote may be asked for before it is chosen.
            'parcels.*.content_category' => ['sometimes', Rule::enum(ParcelContentCategory::class)],
            'parcels.*.is_cod' => ['required', 'boolean:strict'],
            'parcels.*.cod_amount' => ['nullable', 'decimal:0,2', 'multiple_of:1', 'min:0', 'max:999999999.99'],
            'parcels.*.deferred_cod_requested' => ['sometimes', 'boolean:strict'],
            ...$this->codFundingRules(),
            ...$this->expectedArrivalRules($preScheduled),
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            $this->validateServiceFeeMethod($validator);
            foreach ((array) $this->input('parcels', []) as $index => $parcel) {
                if (! is_array($parcel)) {
                    continue;
                }
                $isCod = ($parcel['is_cod'] ?? null) === true;
                $codAmount = $parcel['cod_amount'] ?? null;
                if ($isCod && ($codAmount === null || (float) $codAmount <= 0)) {
                    $validator->errors()->add("parcels.{$index}.cod_amount", 'A positive COD amount is required when the parcel is COD.');
                }
                if (($parcel['is_cod'] ?? null) === false && $codAmount !== null && (float) $codAmount !== 0.0) {
                    $validator->errors()->add("parcels.{$index}.cod_amount", 'The COD amount must be zero or null when the parcel is not COD.');
                }
                $this->validateCodFunding($validator, $index, $parcel);
                $this->validateExpectedArrivalWindow($validator, $index, $parcel);
            }
        }];
    }

    /** @return list<array{size_category: ParcelSize, is_cod: bool, cod_amount: string, deferred_cod_requested: bool}> */
    public function parcels(): array
    {
        return array_map(fn (array $parcel): array => [
            'size_category' => ParcelSize::from($parcel['size_category']),
            'is_cod' => (bool) $parcel['is_cod'],
            'cod_amount' => Money::formatCents(Money::toCents((string) ($parcel['cod_amount'] ?? 0))),
            'deferred_cod_requested' => (bool) ($parcel['deferred_cod_requested'] ?? false),
            ...$this->canonicalFunding($parcel),
        ], $this->validated('parcels'));
    }
}
