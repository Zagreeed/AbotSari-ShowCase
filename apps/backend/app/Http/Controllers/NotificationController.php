<?php

namespace App\Http\Controllers;

use App\Http\Resources\NotificationResource;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

class NotificationController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        return NotificationResource::collection($request->user()->notifications()
            ->when($request->boolean('unread'), fn ($query) => $query->whereNull('read_at'))
            ->latest()->latest('id')
            ->paginate(min($request->integer('per_page', 15), 100)));
    }

    public function unreadCount(Request $request): array
    {
        return ['data' => ['count' => $request->user()->notifications()->whereNull('read_at')->count()]];
    }

    public function read(Request $request, int $notification): NotificationResource
    {
        $model = $request->user()->notifications()->findOrFail($notification);
        Gate::authorize('update', $model);
        if (! $model->read_at) {
            $model->update(['read_at' => now()]);
        }

        return new NotificationResource($model);
    }

    public function readAll(Request $request): array
    {
        $count = $request->user()->notifications()->whereNull('read_at')->update(['read_at' => now()]);

        return ['data' => ['updated' => $count]];
    }
}
