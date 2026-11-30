<?php

namespace App\Services\Files;

use App\Contracts\CloudinaryClient;
use App\Exceptions\PrivateFileOperationException;
use Cloudinary\Api\Exception\AlreadyExists;
use Cloudinary\Api\Exception\AuthorizationRequired;
use Cloudinary\Api\Exception\BadRequest;
use Cloudinary\Api\Exception\GeneralError;
use Cloudinary\Api\Exception\NotAllowed;
use Cloudinary\Api\Exception\NotFound;
use Cloudinary\Api\Exception\RateLimited;
use Cloudinary\Cloudinary;
use GuzzleHttp\Client;
use GuzzleHttp\Exception\ConnectException;
use GuzzleHttp\Exception\RequestException;
use Psr\Http\Message\ResponseInterface;
use Throwable;

final class CloudinarySdkClient implements CloudinaryClient
{
    private ?Cloudinary $cloudinary = null;

    private ?Client $http = null;

    public function __construct(string $cloudName, string $apiKey, string $apiSecret, int $connectTimeout, int $requestTimeout)
    {
        $this->cloudName = $cloudName;
        $this->apiKey = $apiKey;
        $this->apiSecret = $apiSecret;
        $this->connectTimeout = $connectTimeout;
        $this->requestTimeout = $requestTimeout;
    }

    private string $cloudName;

    private string $apiKey;

    private string $apiSecret;

    private int $connectTimeout;

    private int $requestTimeout;

    private function cloudinary(): Cloudinary
    {
        return $this->cloudinary ??= new Cloudinary([
            'cloud' => [
                'cloud_name' => $this->cloudName,
                'api_key' => $this->apiKey,
                'api_secret' => $this->apiSecret,
            ],
            'api' => [
                'connection_timeout' => $this->connectTimeout,
                'timeout' => $this->requestTimeout,
                'upload_timeout' => $this->requestTimeout,
            ],
            'logging' => ['enabled' => false],
        ]);
    }

    private function http(): Client
    {
        return $this->http ??= new Client([
            'base_uri' => 'https://api.cloudinary.com/v1_1/'.rawurlencode($this->cloudName).'/',
            'auth' => [$this->apiKey, $this->apiSecret],
            'connect_timeout' => $this->connectTimeout,
            'timeout' => $this->requestTimeout,
            'http_errors' => false,
        ]);
    }

    public function upload(string $bytes, array $options): array
    {
        $temporaryPath = null;

        try {
            $temporaryPath = tempnam(sys_get_temp_dir(), 'abotsari-cloudinary-');
            if (! is_string($temporaryPath) || file_put_contents($temporaryPath, $bytes, LOCK_EX) !== strlen($bytes)) {
                throw new PrivateFileOperationException('private_stream_unavailable', true);
            }

            return $this->cloudinary()->uploadApi()->upload($temporaryPath, $options)->getArrayCopy();
        } catch (Throwable $exception) {
            throw $this->translate($exception);
        } finally {
            if (is_string($temporaryPath) && is_file($temporaryPath)) {
                @unlink($temporaryPath);
            }
        }
    }

    public function download(string $assetId): mixed
    {
        try {
            $response = $this->http()->get('asset/download', ['query' => ['asset_id' => $assetId], 'stream' => true]);
            $this->assertSuccessful($response);
            $stream = $response->getBody()->detach();
            if (! is_resource($stream)) {
                throw new PrivateFileOperationException('provider_response_malformed', false);
            }

            return $stream;
        } catch (PrivateFileOperationException $exception) {
            throw $exception;
        } catch (Throwable $exception) {
            throw $this->translate($exception);
        }
    }

    public function destroyByAssetId(string $assetId, bool $invalidate): array
    {
        try {
            $this->cloudinary()->adminApi()->deleteAssetsByAssetIds(
                [$assetId],
                ['invalidate' => $invalidate],
            );

            return ['result' => 'ok'];
        } catch (PrivateFileOperationException $exception) {
            throw $exception;
        } catch (Throwable $exception) {
            throw $this->translate($exception);
        }
    }

    public function destroyByPublicId(string $publicId, string $resourceType, string $deliveryType, bool $invalidate): array
    {
        try {
            return $this->cloudinary()->uploadApi()->destroy($publicId, [
                'resource_type' => $resourceType,
                'type' => $deliveryType,
                'invalidate' => $invalidate,
            ])->getArrayCopy();
        } catch (NotFound) {
            return ['result' => 'not found'];
        } catch (Throwable $exception) {
            throw $this->translate($exception);
        }
    }

    public function findByPublicId(string $publicId, string $resourceType, string $deliveryType): ?array
    {
        try {
            return $this->cloudinary()->adminApi()->asset($publicId, [
                'resource_type' => $resourceType,
                'type' => $deliveryType,
                'context' => true,
            ])->getArrayCopy();
        } catch (NotFound) {
            return null;
        } catch (Throwable $exception) {
            throw $this->translate($exception);
        }
    }

    public function countAuthenticatedImagesByPrefix(string $prefix): int
    {
        $prefix = rtrim($prefix, '/');
        $nextCursor = null;
        $seenCursors = [];
        $count = 0;

        try {
            do {
                $options = [
                    'resource_type' => 'image',
                    'type' => 'authenticated',
                    'prefix' => $prefix,
                    'max_results' => 500,
                ];
                if (is_string($nextCursor) && $nextCursor !== '') {
                    $options['next_cursor'] = $nextCursor;
                }
                $result = $this->cloudinary()->adminApi()->assets($options)->getArrayCopy();
                $resources = $result['resources'] ?? [];
                if (! is_array($resources)) {
                    throw new PrivateFileOperationException('provider_response_malformed', false);
                }
                foreach ($resources as $asset) {
                    if (is_array($asset) && str_starts_with((string) ($asset['public_id'] ?? ''), $prefix.'/')) {
                        $count++;
                    }
                }
                $nextCursor = $result['next_cursor'] ?? null;
                if (is_string($nextCursor) && $nextCursor !== '') {
                    if (isset($seenCursors[$nextCursor])) {
                        throw new PrivateFileOperationException('provider_response_malformed', false);
                    }
                    $seenCursors[$nextCursor] = true;
                }
            } while (is_string($nextCursor) && $nextCursor !== '');

            return $count;
        } catch (Throwable $exception) {
            throw $this->translate($exception);
        }
    }

    private function assertSuccessful(ResponseInterface $response, bool $missingIsSuccess = false): void
    {
        $status = $response->getStatusCode();
        if ($status >= 200 && $status < 300) {
            return;
        }
        if ($status === 404 && $missingIsSuccess) {
            return;
        }
        if ($status === 404) {
            throw new PrivateFileOperationException('provider_object_missing', false);
        }
        if (in_array($status, [408, 429], true) || $status >= 500) {
            throw new PrivateFileOperationException('provider_unavailable', true);
        }

        throw new PrivateFileOperationException(
            in_array($status, [401, 403], true) ? 'provider_authentication_failed' : 'provider_request_rejected',
            false,
        );
    }

    /** @return array<string, mixed> */
    private function json(ResponseInterface $response): array
    {
        if ($response->getStatusCode() === 404) {
            return ['result' => 'not found'];
        }
        $decoded = json_decode((string) $response->getBody(), true);
        if (! is_array($decoded)) {
            throw new PrivateFileOperationException('provider_response_malformed', false);
        }

        return $decoded;
    }

    private function translate(Throwable $exception): PrivateFileOperationException
    {
        if ($exception instanceof PrivateFileOperationException) {
            return $exception;
        }
        if ($exception instanceof NotFound) {
            return new PrivateFileOperationException('provider_object_missing', false);
        }
        if ($exception instanceof AuthorizationRequired || $exception instanceof NotAllowed) {
            return new PrivateFileOperationException('provider_authentication_failed', false);
        }
        if ($exception instanceof AlreadyExists) {
            return new PrivateFileOperationException('provider_asset_already_exists', false);
        }
        if ($exception instanceof BadRequest) {
            return new PrivateFileOperationException('provider_request_rejected', false);
        }
        if ($exception instanceof RateLimited) {
            return new PrivateFileOperationException('provider_rate_limited', true);
        }
        if ($exception instanceof GeneralError || $exception instanceof ConnectException) {
            return new PrivateFileOperationException('provider_unavailable', true);
        }
        if ($exception instanceof RequestException) {
            $status = $exception->getResponse()?->getStatusCode();
            if ($status === 404) {
                return new PrivateFileOperationException('provider_object_missing', false);
            }
            if ($status === 408 || $status === 429 || ($status !== null && $status >= 500)) {
                return new PrivateFileOperationException('provider_unavailable', true);
            }
            if ($status !== null) {
                return new PrivateFileOperationException('provider_request_rejected', false);
            }
        }

        return new PrivateFileOperationException('provider_unavailable', true);
    }
}
