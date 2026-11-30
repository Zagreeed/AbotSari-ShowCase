<?php

namespace App\Actions\DeferredCod;

use App\Actions\Support\RecordBookingActivity;
use App\Actions\Support\RunIdempotently;
use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\DeferredCodStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\StoreSetting;
use App\Models\User;

final class RequestDeferredCod
{
    public function __construct(private RunIdempotently $idempotency, private RecordBookingActivity $activity) {}

    public function handle(User $shopper, Booking $booking, Parcel $parcel, string $key): DeferredCodRecord
    {
        /** @var DeferredCodRecord $record */
        $record = $this->idempotency->model($shopper, 'deferred_cod.request', $key, ['booking_id' => $booking->id, 'parcel_id' => $parcel->id], function () use ($shopper, $booking, $parcel): DeferredCodRecord {
            $locked = Booking::query()->lockForUpdate()->findOrFail($booking->id);
            $locked->shopper->ensureDeferredCodEligible();
            $lockedParcel = $locked->parcels()->whereKey($parcel->id)->lockForUpdate()->firstOrFail();
            $settings = StoreSetting::query()->where('store_id', $locked->store_id)->lockForUpdate()->firstOrFail();
            $requestedCents = $locked->parcels()->whereHas('deferredCodRecord')->with('deferredCodRecord')->get()
                ->sum(fn ($item): int => $this->cents((string) $item->deferredCodRecord->cod_amount));
            $eligible = $locked->status === BookingStatus::Pending
                && $locked->booking_type === BookingType::OnDemand
                && $lockedParcel->is_cod
                && $settings->deferred_cod_enabled
                && $requestedCents + $this->cents($lockedParcel->cod_amount) <= $this->cents($settings->max_deferred_cod_amount);
            if (! $eligible || $lockedParcel->deferredCodRecord()->exists()) {
                throw new BusinessRuleException('DEFERRED_COD_NOT_ELIGIBLE', 'This booking is not eligible for Deferred COD.', 409);
            }
            $record = $lockedParcel->deferredCodRecord()->create([
                'cod_amount' => $lockedParcel->cod_amount,
                'max_coverage' => $settings->max_deferred_cod_amount,
                'status' => DeferredCodStatus::Pending,
                'requested_at' => now(),
            ]);
            $this->activity->handle($locked, $shopper, 'deferred_cod.requested', null, 'pending', ['parcel_id' => $lockedParcel->id], [
                ['user' => $locked->store->owner->user, 'title' => 'Deferred COD requested', 'message' => 'A shopper requested Deferred COD.'],
            ]);

            return $record;
        });

        return $record;
    }

    private function cents(string $amount): int
    {
        [$whole, $fraction] = array_pad(explode('.', $amount, 2), 2, '');

        return ((int) $whole * 100) + (int) str_pad(substr($fraction, 0, 2), 2, '0');
    }
}
