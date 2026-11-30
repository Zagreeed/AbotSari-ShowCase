<?php

namespace App\Http\Controllers;

use App\Services\Providers\ProviderReadinessService;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Http\JsonResponse;

class ReadinessController extends Controller
{
    #[Response(status: 200, description: 'The service is ready.', type: 'array{status: string}')]
    #[Response(status: 503, description: 'The service is not ready.', type: 'array{status: string}')]
    public function __invoke(ProviderReadinessService $readiness): JsonResponse
    {
        $ready = $readiness->ready();

        return response()->json(['status' => $ready ? 'ready' : 'not_ready'], $ready ? 200 : 503);
    }
}
