<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Makes $request->ip() the real client behind the host's proxy (KNOWN-PROBLEMS P4).
 *
 * The app trusts X-Forwarded-For from any peer (bootstrap/app.php), so this middleware owns that
 * header: it always drops what the client sent, and only when a trusted client-IP header is
 * configured (TRUSTED_CLIENT_IP_HEADER) puts that header's value back. On Render, Cloudflare sets
 * True-Client-IP and overwrites any client copy, while X-Forwarded-For ends with Cloudflare's own
 * edge address and keeps whatever the client wrote first. On AWS the header is blank: Caddy
 * serves TLS directly, so the connecting address is the client and forwarded headers are dropped.
 */
class ResolveClientIp
{
    public function handle(Request $request, Closure $next): Response
    {
        $header = config('app.client_ip_header');
        $ip = $header ? $request->headers->get($header) : null;

        $request->headers->remove('X-Forwarded-For');
        if (is_string($ip) && filter_var(trim($ip), FILTER_VALIDATE_IP)) {
            $request->headers->set('X-Forwarded-For', trim($ip));
        }
        // No proxy configured (AWS: Caddy serves TLS itself), so any forwarded scheme or port came
        // from the client; drop them so nobody can make the app think a request was plain http.
        if (! $header) {
            $request->headers->remove('X-Forwarded-Proto');
            $request->headers->remove('X-Forwarded-Port');
        }

        return $next($request);
    }
}
