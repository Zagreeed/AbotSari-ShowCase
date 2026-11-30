<?php

namespace App\Http\Controllers;

use App\Http\Resources\BookingEventResource;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

class BookingTimelineController extends Controller
{
    public function __invoke(Request $request, int $booking): AnonymousResourceCollection
    {
        abort_unless($request->user()->shopperProfile, 403);
        $model = $request->user()->shopperProfile->bookings()->findOrFail($booking);
        Gate::authorize('view', $model);

        return BookingEventResource::collection($model->events()->latest('occurred_at')->paginate(min((int) $request->integer('per_page', 15), 100)));
    }
}
