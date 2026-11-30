<?php

namespace App\Actions\DeferredCod;

use App\Actions\CourierSettlement\RecordCourierPayment;
use App\Models\Booking;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\StoreOwnerProfile;

final class MarkDeferredCodPaid
{
    public function __construct(private readonly RecordCourierPayment $payment) {}

    public function handle(StoreOwnerProfile $owner, Booking $booking, Parcel $parcel, string $key): DeferredCodRecord
    {
        $record = $parcel->deferredCodRecord()->firstOrFail();
        $this->payment->handle($owner, $booking, $parcel, (string) $record->cod_amount, 'Recorded through the Deferred-COD compatibility endpoint.', null, $key);

        return $record->fresh();
    }
}
