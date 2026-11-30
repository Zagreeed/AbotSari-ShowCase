<?php

namespace App\Http\Controllers;

use App\Actions\Parcel\ReplaceReceiptPhoto;
use App\Http\Requests\Parcel\ReplaceReceiptPhotoRequest;
use App\Http\Resources\BookingResource;
use App\Models\Booking;
use App\Services\Files\PrivateFileResponse;
use App\Services\OwnedStoreService;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response as ApiResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReceiptPhotoController extends Controller
{
    public function __construct(private readonly OwnedStoreService $stores, private PrivateFileResponse $files) {}

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this mutation.', required: true, type: 'string', infer: false)]
    #[ApiResponse(
        status: 409,
        description: 'Only the receipt photo of a received parcel can be replaced.',
        type: 'array{message: string, errors: array{domain: list<string>}}',
        examples: [['message' => 'The receipt photo may only be replaced while the parcel is received.', 'errors' => ['domain' => ['PARCEL_PHOTO_REPLACEMENT_CLOSED']]]],
    )]
    #[ApiResponse(429, 'Private-file upload rate limit exceeded.')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function replace(ReplaceReceiptPhotoRequest $request, int $booking, int $parcel, ReplaceReceiptPhoto $action): BookingResource
    {
        [$model, $parcelModel] = $this->stores->bookingParcel($request->user(), $booking, $parcel, parcelWith: ['receiptPhoto']);

        return new BookingResource($action->handle($request->user(), $model, $parcelModel, $request->file('receipt_photo'), $request->idempotencyKey())
            ->loadMissing(['shopper.user', 'parcels.deferredCodRecord', 'parcels.courierSettlement']));
    }

    /** The shopper's own view of the photo taken when their parcel was received. */
    #[ApiResponse(200, 'Authorized private parcel receipt-photo stream.', mediaType: 'application/octet-stream', format: 'binary')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function shopper(Request $request, int $booking, int $parcel): StreamedResponse
    {
        $bookingModel = Booking::query()->where('shopper_profile_id', $request->user()->shopperProfile?->id)->findOrFail($booking);
        $parcelModel = $bookingModel->parcels()->with('receiptPhoto')->findOrFail($parcel);
        $file = $parcelModel->receiptPhoto;
        abort_unless($file, 404);

        return $this->files->inline($file);
    }

    #[ApiResponse(200, 'Authorized private parcel receipt-photo stream.', mediaType: 'application/octet-stream', format: 'binary')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function show(Request $request, int $booking, int $parcel): StreamedResponse
    {
        [, $parcelModel] = $this->stores->bookingParcel($request->user(), $booking, $parcel, parcelWith: ['receiptPhoto']);
        $file = $parcelModel->receiptPhoto;
        abort_unless($file, 404);

        return $this->files->inline($file);
    }
}
