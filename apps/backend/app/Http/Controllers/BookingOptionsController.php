<?php

namespace App\Http\Controllers;

use App\Http\Resources\BookingOptionsResource;
use Illuminate\Http\Request;

class BookingOptionsController extends Controller
{
    public function __invoke(Request $request): BookingOptionsResource
    {
        abort_unless($request->user()?->shopperProfile, 403);

        return new BookingOptionsResource($request->user()->shopperProfile);
    }
}
