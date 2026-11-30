<?php

namespace App\Http\Controllers;

use App\Http\Requests\History\TransactionIndexRequest;
use App\Http\Resources\TransactionResource;
use App\Models\Booking;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class TransactionController extends Controller
{
    private const TERMINAL = ['completed', 'cancelled', 'declined', 'expired'];

    public function index(TransactionIndexRequest $request): AnonymousResourceCollection
    {
        abort_unless($request->user()->shopperProfile, 403);
        $query = Booking::query()->where('shopper_profile_id', $request->user()->shopperProfile->id)
            ->whereIn('status', self::TERMINAL)->with(['store:id,name', 'parcels.deferredCodRecord']);
        $this->filters($query, $request);

        return TransactionResource::collection($query->paginate($request->integer('per_page', 15))->withQueryString());
    }

    public function show(TransactionIndexRequest $request, int $booking): TransactionResource
    {
        abort_unless($request->user()->shopperProfile, 403);
        $model = Booking::query()->where('shopper_profile_id', $request->user()->shopperProfile->id)
            ->whereIn('status', self::TERMINAL)->with(['store:id,name', 'parcels.deferredCodRecord'])->findOrFail($booking);

        return new TransactionResource($model);
    }

    /** @param Builder<Booking> $query */
    private function filters(Builder $query, TransactionIndexRequest $request): void
    {
        $query->when($request->input('status'), fn ($bookings, $status) => $bookings->where('status', $status));
        $query->when($request->input('from'), fn ($bookings, $from) => $bookings->whereDate('created_at', '>=', $from));
        $query->when($request->input('to'), fn ($bookings, $to) => $bookings->whereDate('created_at', '<=', $to));
        $request->input('sort', 'newest') === 'oldest' ? $query->oldest() : $query->latest();
    }
}
