<?php

namespace App\Services\Push;

use App\Support\PushResult;
use Carbon\CarbonImmutable;
use Illuminate\Http\Client\Response;

final class FcmResponseClassifier
{
    public function classify(Response $response, bool $payloadWasLocallyValid, int $latencyMilliseconds): PushResult
    {
        $status = $response->status();
        $statusClass = intdiv($status, 100);

        if ($response->successful()) {
            return is_string($response->json('name')) && $response->json('name') !== ''
                ? PushResult::sentWithTelemetry($statusClass, $latencyMilliseconds)
                : PushResult::terminal('malformed_provider_response', $statusClass, $latencyMilliseconds);
        }

        $providerStatus = $this->providerStatus($response);
        if ($providerStatus === 'UNREGISTERED') {
            return PushResult::invalidDevice('device_unregistered', $statusClass, $latencyMilliseconds);
        }
        if ($providerStatus === 'INVALID_ARGUMENT') {
            return $payloadWasLocallyValid && $this->hasFcmInvalidRegistrationDetail($response)
                ? PushResult::invalidDevice('invalid_registration_token', $statusClass, $latencyMilliseconds)
                : PushResult::terminal('invalid_payload', $statusClass, $latencyMilliseconds);
        }
        if ($providerStatus === 'SENDER_ID_MISMATCH') {
            return PushResult::terminal('sender_id_mismatch', $statusClass, $latencyMilliseconds);
        }
        if ($status === 401) {
            return PushResult::terminal('provider_authentication_failed', $statusClass, $latencyMilliseconds);
        }
        if ($status === 403) {
            return PushResult::terminal('provider_permission_denied', $statusClass, $latencyMilliseconds);
        }
        if ($status === 429) {
            return PushResult::retryable('provider_rate_limited', $this->retryAfter($response), $statusClass, $latencyMilliseconds);
        }
        if ($status >= 500 && $status <= 599) {
            return PushResult::retryable('provider_unavailable', null, $statusClass, $latencyMilliseconds);
        }

        return PushResult::terminal('provider_request_rejected', $statusClass, $latencyMilliseconds);
    }

    private function providerStatus(Response $response): ?string
    {
        $details = $response->json('error.details');
        if (is_array($details)) {
            foreach ($details as $detail) {
                if (is_array($detail) && is_string($detail['errorCode'] ?? null)) {
                    return $detail['errorCode'];
                }
            }
        }

        $status = $response->json('error.status');

        return is_string($status) ? $status : null;
    }

    private function hasFcmInvalidRegistrationDetail(Response $response): bool
    {
        $details = $response->json('error.details');
        if (! is_array($details)) {
            return false;
        }

        foreach ($details as $detail) {
            if (! is_array($detail)) {
                continue;
            }
            $type = (string) ($detail['@type'] ?? '');
            if (str_contains($type, 'google.firebase.fcm.v1.FcmError') && ($detail['errorCode'] ?? null) === 'INVALID_ARGUMENT') {
                return true;
            }
        }

        return false;
    }

    private function retryAfter(Response $response): int
    {
        $value = trim($response->header('Retry-After'));
        if (ctype_digit($value)) {
            return max(60, (int) $value);
        }

        try {
            return max(60, CarbonImmutable::parse($value)->getTimestamp() - now()->getTimestamp());
        } catch (\Throwable) {
            return 60;
        }
    }
}
