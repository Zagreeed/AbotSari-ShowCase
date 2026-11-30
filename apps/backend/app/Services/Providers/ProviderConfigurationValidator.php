<?php

namespace App\Services\Providers;

use App\Contracts\PrivateFileStore;
use App\Enums\PrivateFileDriver;
use App\Exceptions\ProviderConfigurationException;
use Cloudinary\Cloudinary;
use Google\Auth\ApplicationDefaultCredentials;
use Resend\Client;
use Throwable;

final class ProviderConfigurationValidator
{
    public function __construct(private PrivateFileStore $privateFiles) {}

    public function validate(): void
    {
        $issues = [];

        $pushDriver = (string) config('services.fcm.driver', 'null');
        if (! in_array($pushDriver, ['null', 'fcm'], true)) {
            $issues[] = ['component' => 'push', 'variable' => 'PUSH_DRIVER', 'reason_code' => 'unsupported_driver'];
        }

        $privateDriver = (string) config('private-files.driver', PrivateFileDriver::Local->value);
        if (PrivateFileDriver::tryFrom($privateDriver) === null) {
            $issues[] = ['component' => 'private_files', 'variable' => 'PRIVATE_FILES_DISK', 'reason_code' => 'unsupported_driver'];
        }

        if (in_array(config('database.default'), ['mysql', 'mariadb'], true)) {
            $connection = config('database.connections.'.config('database.default'), []);
            foreach (['host' => 'DB_HOST', 'port' => 'DB_PORT', 'database' => 'DB_DATABASE', 'username' => 'DB_USERNAME', 'password' => 'DB_PASSWORD'] as $key => $variable) {
                $this->required($issues, 'database', $variable, $connection[$key] ?? null);
            }
            $this->readableAbsoluteFile($issues, 'database', 'MYSQL_ATTR_SSL_CA', $connection['tls_ca'] ?? null);
        }

        if (config('mail.default') === 'resend') {
            $this->required($issues, 'mail', 'RESEND_API_KEY', config('services.resend.key'));
            $from = config('mail.from.address');
            $this->required($issues, 'mail', 'MAIL_FROM_ADDRESS', $from);
            if (is_string($from) && strtolower($from) !== 'no-reply@intprog.me') {
                $issues[] = ['component' => 'mail', 'variable' => 'MAIL_FROM_ADDRESS', 'reason_code' => 'unverified_sender'];
            }
            foreach (['connect_timeout' => 'RESEND_CONNECT_TIMEOUT', 'timeout' => 'RESEND_REQUEST_TIMEOUT'] as $key => $variable) {
                $timeout = config("mail.mailers.resend.client.{$key}");
                if (! is_numeric($timeout) || (float) $timeout <= 0 || (float) $timeout > 30) {
                    $issues[] = ['component' => 'mail', 'variable' => $variable, 'reason_code' => 'invalid_timeout'];
                }
            }
            if (! class_exists(Client::class)) {
                $issues[] = ['component' => 'mail', 'variable' => 'RESEND_API_KEY', 'reason_code' => 'sdk_missing'];
            }
        }

        if ($pushDriver === 'fcm') {
            $endpoint = config('services.fcm.endpoint');
            $this->required($issues, 'push', 'FCM_ENDPOINT', $endpoint);
            if (is_string($endpoint) && trim($endpoint) !== '' && ! $this->validHttpsEndpoint($endpoint)) {
                $issues[] = ['component' => 'push', 'variable' => 'FCM_ENDPOINT', 'reason_code' => 'https_url_required'];
            }
            $this->required($issues, 'push', 'FIREBASE_PROJECT_ID', config('services.fcm.project_id'));
            $projectId = config('services.fcm.project_id');
            if (is_string($projectId) && $projectId !== '' && preg_match('/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/', $projectId) !== 1) {
                $issues[] = ['component' => 'push', 'variable' => 'FIREBASE_PROJECT_ID', 'reason_code' => 'invalid_project_id'];
            }
            foreach ([
                'connect_timeout' => ['FCM_CONNECT_TIMEOUT', 1, 30],
                'request_timeout' => ['FCM_REQUEST_TIMEOUT', 1, 30],
                'max_messages_per_minute' => ['FCM_MAX_MESSAGES_PER_MINUTE', 1, 10000],
                'max_attempts' => ['FCM_MAX_ATTEMPTS', 1, 20],
                'retry_max_seconds' => ['FCM_RETRY_MAX_SECONDS', 60, 86400],
                'retry_window_minutes' => ['FCM_RETRY_WINDOW_MINUTES', 1, 1440],
            ] as $key => [$variable, $minimum, $maximum]) {
                $value = config("services.fcm.{$key}");
                if (! is_int($value) || $value < $minimum || $value > $maximum) {
                    $issues[] = ['component' => 'push', 'variable' => $variable, 'reason_code' => 'invalid_bound'];
                }
            }
            $cacheStore = (string) config('cache.default');
            $cacheDriver = config("cache.stores.{$cacheStore}.driver");
            if (! is_string($cacheDriver) || in_array($cacheDriver, ['array', 'file', 'null'], true)) {
                $issues[] = ['component' => 'push', 'variable' => 'CACHE_STORE', 'reason_code' => 'shared_cache_required'];
            }
            $credentials = config('services.fcm.credentials');
            if (filled($credentials)) {
                $this->readableAbsoluteFile($issues, 'push', 'GOOGLE_APPLICATION_CREDENTIALS', $credentials);
            } else {
                try {
                    ApplicationDefaultCredentials::getCredentials('https://www.googleapis.com/auth/firebase.messaging');
                } catch (Throwable) {
                    $issues[] = ['component' => 'push', 'variable' => 'GOOGLE_APPLICATION_CREDENTIALS', 'reason_code' => 'adc_unresolvable'];
                }
            }
        }

        if ($privateDriver === PrivateFileDriver::Cloudinary->value) {
            foreach (['cloud_name' => 'CLOUDINARY_CLOUD_NAME', 'api_key' => 'CLOUDINARY_API_KEY', 'api_secret' => 'CLOUDINARY_API_SECRET', 'folder' => 'CLOUDINARY_FOLDER'] as $key => $variable) {
                $this->required($issues, 'private_files', $variable, config("private-files.cloudinary.{$key}"));
            }
            if (! $this->privateFiles->supports('cloudinary')) {
                $issues[] = ['component' => 'private_files', 'variable' => 'PRIVATE_FILES_DISK', 'reason_code' => 'adapter_not_registered'];
            }
            foreach (['connect_timeout' => 'CLOUDINARY_CONNECT_TIMEOUT', 'request_timeout' => 'CLOUDINARY_REQUEST_TIMEOUT'] as $key => $variable) {
                $timeout = config("private-files.cloudinary.{$key}");
                if (! is_int($timeout) || $timeout < 1 || $timeout > 30) {
                    $issues[] = ['component' => 'private_files', 'variable' => $variable, 'reason_code' => 'invalid_timeout'];
                }
            }
            $folder = config('private-files.cloudinary.folder');
            if (is_string($folder) && trim($folder) !== '' && ! $this->normalizedFolder($folder)) {
                $issues[] = ['component' => 'private_files', 'variable' => 'CLOUDINARY_FOLDER', 'reason_code' => 'invalid_folder'];
            }
            if (! class_exists(Cloudinary::class)) {
                $issues[] = ['component' => 'private_files', 'variable' => 'PRIVATE_FILES_DISK', 'reason_code' => 'sdk_missing'];
            }
        }

        if ($issues !== []) {
            throw new ProviderConfigurationException($issues);
        }
    }

    private function normalizedFolder(string $folder): bool
    {
        return $folder === trim(str_replace('\\', '/', $folder), '/')
            && preg_match('/^[A-Za-z0-9][A-Za-z0-9._-]*(\/[A-Za-z0-9][A-Za-z0-9._-]*)*$/', $folder) === 1
            && ! str_contains($folder, '..')
            && preg_match('/[\x00-\x1F\x7F]/', $folder) !== 1;
    }

    private function validHttpsEndpoint(string $endpoint): bool
    {
        $trimmed = trim($endpoint);
        $parts = parse_url($trimmed);

        return is_array($parts)
            && ($parts['scheme'] ?? null) === 'https'
            && isset($parts['host'])
            && $parts['host'] !== ''
            && ! isset($parts['user'])
            && ! isset($parts['pass'])
            && ! isset($parts['query'])
            && ! isset($parts['fragment']);
    }

    private function required(array &$issues, string $component, string $variable, mixed $value): void
    {
        if (! is_string($value) || trim($value) === '') {
            $issues[] = compact('component', 'variable') + ['reason_code' => 'required'];
        }
    }

    private function readableAbsoluteFile(array &$issues, string $component, string $variable, mixed $value): void
    {
        if (! is_string($value) || trim($value) === '') {
            return;
        }
        $absolute = str_starts_with($value, '/') || preg_match('/^[A-Za-z]:[\\\\\/]/', $value) === 1;
        if (! $absolute) {
            $issues[] = compact('component', 'variable') + ['reason_code' => 'absolute_path_required'];
        } elseif (! is_readable($value)) {
            $issues[] = compact('component', 'variable') + ['reason_code' => 'file_not_readable'];
        }
    }
}
