<?php

namespace App\Http\Controllers;

use App\Http\Resources\PricingPolicyResource;
use App\Models\PricingPolicy;
use Illuminate\Support\Facades\Gate;

class PricingPolicyController extends Controller
{
    public function show(): PricingPolicyResource
    {
        Gate::authorize('viewCurrent', PricingPolicy::class);

        return new PricingPolicyResource(PricingPolicy::current());
    }
}
