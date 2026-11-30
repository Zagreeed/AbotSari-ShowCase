<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureActiveAccount
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->user()?->is_active) {
            return response()->json(['message' => 'This account is inactive.', 'errors' => ['domain' => ['ACCOUNT_INACTIVE']]], 403);
        }

        return $next($request);
    }
}
