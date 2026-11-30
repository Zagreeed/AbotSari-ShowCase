<?php

use App\Exceptions\BusinessRuleException;
use App\Exceptions\PrivateFileOperationException;
use App\Http\Middleware\ResolveClientIp;
use App\Models\AuditLog;
use App\Models\PaymentReference;
use App\Services\Admin\RecordAdminRefusal;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        apiPrefix: 'api/v1',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Behind a proxy the scheme comes from X-Forwarded-Proto. X-Forwarded-For is trusted too, but
        // ResolveClientIp rewrites it first (and drops it on AWS), so a client can't fake its IP (P4).
        $middleware->prepend(ResolveClientIp::class);
        // There is no web login page: a signed-out request gets a 401 (JSON for api/*), never a
        // redirect to route('login'), which doesn't exist and used to turn into a 500.
        $middleware->redirectGuestsTo(fn () => null);
        $middleware->trustProxies(at: '*', headers: Request::HEADER_X_FORWARDED_FOR
            | Request::HEADER_X_FORWARDED_PROTO
            | Request::HEADER_X_FORWARDED_PORT);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*'),
        );
        $exceptions->render(function (BusinessRuleException $exception, Request $request) {
            if ($request->is('api/*')) {
                if ($exception->errorCode === 'PAYMENT_REFERENCE_DUPLICATE') {
                    $paymentReferenceId = (int) $request->route('paymentReference');
                    AuditLog::create([
                        'actor_user_id' => $request->user()?->id,
                        'subject_type' => PaymentReference::class,
                        'subject_id' => $paymentReferenceId ?: null,
                        'action' => 'payment.reference.duplicate_rejected',
                        'outcome' => 'failure',
                        'metadata' => $paymentReferenceId ? ['payment_reference_id' => $paymentReferenceId] : null,
                        'occurred_at' => now(),
                    ]);
                }
                try {
                    app(RecordAdminRefusal::class)($exception, $request);
                } catch (Throwable $failure) {
                    // The refusal still reaches the admin even if its audit row can't be written.
                    report($failure);
                }

                return response()->json($exception->payload(), $exception->status);
            }
        });
        $exceptions->render(function (PrivateFileOperationException $exception, Request $request) {
            if ($request->is('api/*')) {
                return response()->json(['message' => 'The private file service is temporarily unavailable.'], $exception->isMissing() ? 404 : 503);
            }
        });
    })->create();
