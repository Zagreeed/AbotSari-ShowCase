<?php

namespace App\Data\Booking;

use App\Enums\BookingType;
use App\Enums\ParcelContentCategory;
use App\Enums\ParcelSize;
use App\Enums\PaymentMethod;
use App\Support\Money;

final readonly class CreateBookingData
{
    /**
     * @param  list<array{
     *     courier_name: string|null,
     *     tracking_number: string|null,
     *     description: string|null,
     *     size_category: ParcelSize,
     *     content_category: ParcelContentCategory,
     *     is_cod: bool,
     *     cod_amount: string,
     *     deferred_cod_requested: bool,
     *     expected_from: string|null,
     *     expected_until: string|null
     * }>  $parcels
     */
    public function __construct(
        public int $storeId,
        public BookingType $bookingType,
        public PaymentMethod $paymentMethod,
        public array $parcels,
        public ?string $notes,
        public string $termsVersion,
        public string $idempotencyKey,
    ) {}

    /** @return array<string, mixed> */
    public function fingerprint(): array
    {
        return [
            'store_id' => $this->storeId,
            'booking_type' => $this->bookingType->value,
            'payment_method' => $this->paymentMethod->value,
            'notes' => $this->notes,
            'terms_version' => $this->termsVersion,
            'parcels' => array_map(fn (array $parcel): array => [
                ...$parcel,
                'size_category' => $parcel['size_category']->value,
                'content_category' => $parcel['content_category']->value,
            ], $this->parcels),
        ];
    }

    public function parcelCount(): int
    {
        return count($this->parcels);
    }

    public function deferredCodTotal(): string
    {
        $cents = array_sum(array_map(
            fn (array $parcel): int => $parcel['deferred_cod_requested'] ? Money::toCents($parcel['cod_amount']) : 0,
            $this->parcels,
        ));

        return number_format($cents / 100, 2, '.', '');
    }
}
