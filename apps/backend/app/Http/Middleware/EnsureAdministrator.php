<?php

namespace App\Http\Middleware;

use App\Enums\UserRole;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureAdministrator
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        $allowed = $user
            && $user->role === UserRole::Administrator
            && $user->is_active
            && $user->email_verified_at
            && $user->administratorProfile
            && $user->tokenCan('admin');

        abort_unless($allowed, 403, 'Administrator access is required.');

        return $next($request);
    }
}
