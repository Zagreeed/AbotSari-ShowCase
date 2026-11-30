<?php

namespace App\Services\Push;

use App\Contracts\FcmAccessTokenProvider;
use App\Contracts\PushGateway;
use App\Exceptions\FcmAuthenticationException;
use App\Models\Device;
use App\Models\Notification;
use App\Support\PushResult;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;

final class FcmPushGateway implements PushGateway
{
    public function __construct(
        private readonly FcmAccessTokenProvider $tokens,
        private readonly FcmPayloadBuilder $payloads,
        private readonly FcmResponseClassifier $responses,
    ) {}

    public function send(Device $device, Notification $notification): PushResult
    {
        $payload = $this->payloads->build($device, $notification);
        if ($payload->body === null) {
            return PushResult::terminal($payload->reasonCode ?? 'invalid_payload');
        }

        try {
            $accessToken = $this->tokens->accessToken();
        } catch (FcmAuthenticationException $exception) {
            return $exception->retryable
                ? PushResult::retryable($exception->reasonCode)
                : PushResult::terminal($exception->reasonCode);
        }

        $limitKey = 'fcm:send';
        $count = RateLimiter::hit($limitKey, 60);
        if ($count > (int) config('services.fcm.max_messages_per_minute', 100)) {
            RateLimiter::decrement($limitKey);

            return PushResult::deferred(max(1, RateLimiter::availableIn('fcm:send')));
        }

        $startedAt = hrtime(true);
        try {
            $response = Http::withToken($accessToken)
                ->acceptJson()
                ->asJson()
                ->connectTimeout((int) config('services.fcm.connect_timeout', 3))
                ->timeout((int) config('services.fcm.request_timeout', 10))
                ->post($this->endpoint(), $payload->body);
            $result = $this->responses->classify($response, true, (int) ((hrtime(true) - $startedAt) / 1_000_000));
        } catch (ConnectionException $exception) {
            $reason = str_contains(strtolower($exception->getMessage()), 'timed out') ? 'provider_timeout' : 'provider_network_error';
            $result = PushResult::retryable($reason);
        }

        Log::log($result->outcome->value === 'sent' ? 'info' : 'warning', 'push.fcm.delivery', [
            'device_id' => $device->id,
            'notification_id' => $notification->id,
            'outcome' => $result->outcome->value,
            'reason_code' => $result->reasonCode,
            'http_status_class' => $result->httpStatusClass,
            'latency_ms' => $result->latencyMilliseconds,
        ]);

        return $result;
    }

    private function endpoint(): string
    {
        $base = rtrim((string) config('services.fcm.endpoint'), '/');

        return $base.'/v1/projects/'.rawurlencode((string) config('services.fcm.project_id')).'/messages:send';
    }
}
