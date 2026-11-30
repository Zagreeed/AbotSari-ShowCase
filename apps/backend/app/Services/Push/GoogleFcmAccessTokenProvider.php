<?php

namespace App\Services\Push;

use App\Contracts\FcmAccessTokenProvider;
use App\Exceptions\FcmAuthenticationException;
use Closure;
use Google\Auth\ApplicationDefaultCredentials;
use Google\Auth\FetchAuthTokenInterface;
use Google\Auth\HttpHandler\HttpHandlerFactory;
use GuzzleHttp\Client;
use Throwable;

final class GoogleFcmAccessTokenProvider implements FcmAccessTokenProvider
{
    public const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

    private ?string $cachedToken = null;

    private int $expiresAt = 0;

    private readonly Closure $credentialsResolver;

    private readonly Closure $clock;

    public function __construct(
        private readonly int $connectTimeout = 3,
        private readonly int $requestTimeout = 10,
        ?Closure $credentialsResolver = null,
        ?Closure $clock = null,
    ) {
        $this->credentialsResolver = $credentialsResolver ?? fn (array $scopes): FetchAuthTokenInterface => ApplicationDefaultCredentials::getCredentials($scopes);
        $this->clock = $clock ?? fn (): int => time();
    }

    public function accessToken(): string
    {
        $now = ($this->clock)();
        if ($this->cachedToken !== null && $now < $this->expiresAt - 60) {
            return $this->cachedToken;
        }

        try {
            $credentials = ($this->credentialsResolver)([self::SCOPE]);
        } catch (Throwable) {
            throw new FcmAuthenticationException('adc_unresolvable', false);
        }

        try {
            $httpHandler = HttpHandlerFactory::build(new Client([
                'connect_timeout' => $this->connectTimeout,
                'timeout' => $this->requestTimeout,
            ]), false);
            $token = $credentials->fetchAuthToken($httpHandler);
        } catch (Throwable) {
            throw new FcmAuthenticationException('oauth_token_unavailable', true);
        }

        $accessToken = $token['access_token'] ?? null;
        if (! is_string($accessToken) || $accessToken === '') {
            throw new FcmAuthenticationException('oauth_access_token_missing', false);
        }

        $expiresIn = is_numeric($token['expires_in'] ?? null) ? max(1, (int) $token['expires_in']) : 300;
        $this->cachedToken = $accessToken;
        $this->expiresAt = $now + $expiresIn;

        return $accessToken;
    }
}
