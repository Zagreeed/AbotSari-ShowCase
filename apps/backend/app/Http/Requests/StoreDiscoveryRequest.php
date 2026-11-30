<?php

namespace App\Http\Requests;

use App\Enums\BookingType;
use App\Enums\PaymentMethod;
use App\Models\Store;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreDiscoveryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('discover', Store::class) === true;
    }

    protected function prepareForValidation(): void
    {
        foreach (['payment_method', 'booking_type'] as $field) {
            if (is_string($this->input($field))) {
                $this->merge([$field => strtolower(trim($this->input($field)))]);
            }
        }
        foreach (['bookable', 'deferred_cod'] as $field) {
            if (is_string($this->input($field)) && in_array(strtolower($this->input($field)), ['true', 'false', '1', '0'], true)) {
                $this->merge([$field => filter_var($this->input($field), FILTER_VALIDATE_BOOLEAN)]);
            }
        }
    }

    public function rules(): array
    {
        return [
            'search' => ['sometimes', 'string', 'max:100'],
            'lat' => ['nullable', 'required_with:lng', 'numeric', 'between:-90,90'],
            'lng' => ['nullable', 'required_with:lat', 'numeric', 'between:-180,180'],
            'radius_km' => ['sometimes', 'numeric', 'min:0.1', 'max:50'],
            'bookable' => ['sometimes', 'boolean:strict'],
            'payment_method' => ['sometimes', Rule::enum(PaymentMethod::class)],
            'booking_type' => ['sometimes', Rule::enum(BookingType::class)],
            'deferred_cod' => ['sometimes', 'boolean:strict'],
            'cod_amount' => [Rule::requiredIf($this->input('deferred_cod') === true), 'decimal:0,2', 'gt:0', 'max:999999999.99'],
            // How many parcels the shopper means to book, so credits and capacity are checked for all of them.
            'parcel_count' => ['sometimes', 'integer', 'min:1', 'max:5'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:50'],
        ];
    }
}
