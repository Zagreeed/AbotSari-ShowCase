<?php

namespace App\Http\Controllers;

use App\Actions\Rating\SaveRating;
use App\Http\Requests\Rating\StoreRatingRequest;
use App\Http\Resources\RatingResource;
use App\Models\Booking;
use Illuminate\Http\JsonResponse;

class RatingController extends Controller
{
    public function store(StoreRatingRequest $request, int $booking, SaveRating $action): JsonResponse
    {
        $model = $this->owned($request, $booking);

        return (new RatingResource($action->create($request->user(), $model, $request->validated())->load('shopper.user')))->response()->setStatusCode(201);
    }

    public function update(StoreRatingRequest $request, int $booking, SaveRating $action): RatingResource
    {
        return new RatingResource($action->update($request->user(), $this->owned($request, $booking), $request->validated())->load('shopper.user'));
    }

    private function owned(StoreRatingRequest $request, int $id): Booking
    {
        return Booking::query()->where('shopper_profile_id', $request->user()->shopperProfile->id)->findOrFail($id);
    }
}
