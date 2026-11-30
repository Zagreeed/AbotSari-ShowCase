<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureVerifiedEmail
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->user()?->email_verified_at) {
            return response()->json(['message' => 'Email verification is required.', 'errors' => ['domain' => ['EMAIL_VERIFICATION_REQUIRED']]], 403);
        }

        return $next($request);
    }
}
