<?php

use App\Contracts\PrivateFileStore;
use App\Enums\PrivateFileDriver;
use App\Exceptions\ProviderConfigurationException;
use App\Services\Files\LocalPrivateFileStore;
use App\Services\Files\PrivateFileStoreManager;
use App\Services\Providers\ProviderConfigurationValidator;
use App\Services\Providers\ProviderReadinessService;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Mail\Transport\ResendTransport;
use Illuminate\Support\Facades\Storage;
use Mockery\MockInterface;
use Resend\Client;

uses(RefreshDatabase::class);

it('keeps safe provider defaults and parses only supported private-file drivers', function () {
    expect(config('database.default'))->toBe('sqlite')
        ->and(config('private-files.driver'))->toBe('local')
        ->and(config('services.fcm.driver'))->toBe('null')
        ->and(config('mail.mailers.resend.base_uri'))->toBe('api.resend.com')
        ->and(PrivateFileDriver::tryFrom('local'))->toBe(PrivateFileDriver::Local)
        ->and(PrivateFileDriver::tryFrom('cloudinary'))->toBe(PrivateFileDriver::Cloudinary)
        ->and(PrivateFileDriver::tryFrom('unsupported'))->toBeNull();
});

it('stores streams checks and idempotently deletes local private files', function () {
    Storage::fake('local');
    $store = app(PrivateFileStore::class);

    $stored = $store->store('sanitized bytes', 'evidence', 'pdf', 'raw', ['safe' => true]);
    expect($stored->driver)->toBe('local')
        ->and($stored->metadata)->toBe(['safe' => true])
        ->and($store->exists('local', $stored->path))->toBeTrue();

    $stream = $store->readStream('local', $stored->path);
    expect(is_resource($stream))->toBeTrue()
        ->and(stream_get_contents($stream))->toBe('sanitized bytes');
    fclose($stream);

    expect($store->delete('local', $stored->path))->toBeTrue()
        ->and($store->delete('local', $stored->path))->toBeTrue();

    expect(fn () => $store->store('bytes', 'evidence', 'bin', 'other'))
        ->toThrow(InvalidArgumentException::class, 'classification');
});

it('resolves existing files by their recorded driver instead of the selected writer', function () {
    Storage::fake('local');
    Storage::disk('local')->put('legacy/file.txt', 'legacy');
    config()->set('private-files.driver', 'cloudinary');

    $manager = new PrivateFileStoreManager(['local' => new LocalPrivateFileStore]);
    expect($manager->exists('local', 'legacy/file.txt'))->toBeTrue()
        ->and($manager->readiness('cloudinary')['reason_code'])->toBe('adapter_not_registered');
});

it('reports selected production configuration issues without exposing values or paths', function () {
    config()->set('database.default', 'mysql');
    config()->set('database.connections.mysql.host', 'sensitive-host');
    config()->set('database.connections.mysql.port', '4000');
    config()->set('database.connections.mysql.database', 'secret-db');
    config()->set('database.connections.mysql.username', 'secret-user');
    config()->set('database.connections.mysql.password', 'secret-password');
    config()->set('database.connections.mysql.tls_ca', 'relative/secret-ca.pem');
    config()->set('mail.default', 'resend');
    config()->set('services.resend.key', 're_secret_key');
    config()->set('mail.from.address', 'hello@example.com');
    config()->set('services.fcm.driver', 'null');
    config()->set('private-files.driver', 'cloudinary');
    config()->set('private-files.cloudinary', [
        'cloud_name' => 'secret-cloud', 'api_key' => 'secret-api-key', 'api_secret' => 'secret-api-secret', 'folder' => '',
    ]);

    try {
        app(ProviderConfigurationValidator::class)->validate();
        $this->fail('Expected provider configuration validation to fail.');
    } catch (ProviderConfigurationException $exception) {
        expect($exception->getMessage())->toContain('MYSQL_ATTR_SSL_CA', 'absolute_path_required', 'MAIL_FROM_ADDRESS', 'unverified_sender', 'CLOUDINARY_FOLDER')
            ->not->toContain('sensitive-host', 'secret-db', 'secret-user', 'secret-password', 'relative/secret-ca.pem', 're_secret_key', 'secret-cloud', 'secret-api-key', 'secret-api-secret');
    } finally {
        config()->set('database.default', 'sqlite');
    }
});

it('configures the native Resend SDK with a verified sender and bounded timeouts', function () {
    config()->set('mail.default', 'resend');
    config()->set('services.resend.key', 're_test_only');
    config()->set('mail.mailers.resend.key', 're_test_only');
    config()->set('mail.from.address', 'no-reply@intprog.me');
    config()->set('mail.mailers.resend.client.connect_timeout', 3);
    config()->set('mail.mailers.resend.client.timeout', 10);

    expect(class_exists(Client::class))->toBeTrue()
        ->and(fn () => app(ProviderConfigurationValidator::class)->validate())->not->toThrow(ProviderConfigurationException::class)
        ->and(app('mail.manager')->mailer('resend')->getSymfonyTransport())->toBeInstanceOf(ResendTransport::class);
});

it('validates only selected providers', function () {
    config()->set('database.default', 'sqlite');
    config()->set('mail.default', 'array');
    config()->set('services.fcm.driver', 'null');
    config()->set('private-files.driver', 'local');

    expect(fn () => app(ProviderConfigurationValidator::class)->validate())->not->toThrow(ProviderConfigurationException::class);
});

it('rejects unsupported push drivers and unsafe FCM bounds without exposing configured values', function () {
    config()->set('services.fcm.driver', 'unsupported-secret-driver');

    expect(fn () => app(ProviderConfigurationValidator::class)->validate())
        ->toThrow(ProviderConfigurationException::class, 'variable=PUSH_DRIVER')
        ->and(fn () => app(ProviderConfigurationValidator::class)->validate())
        ->toThrow(ProviderConfigurationException::class, 'unsupported_driver');

    config()->set('services.fcm.driver', 'fcm');
    config()->set('services.fcm.project_id', 'INVALID_PROJECT_VALUE');
    config()->set('services.fcm.credentials', __FILE__);
    config()->set('services.fcm.connect_timeout', 0);
    config()->set('cache.default', 'array');

    try {
        app(ProviderConfigurationValidator::class)->validate();
        $this->fail('Expected FCM validation to fail.');
    } catch (ProviderConfigurationException $exception) {
        expect($exception->getMessage())->toContain('invalid_project_id', 'FCM_CONNECT_TIMEOUT', 'shared_cache_required')
            ->not->toContain('INVALID_PROJECT_VALUE', 'unsupported-secret-driver');
    }
});

it('requires a sanitized HTTPS FCM endpoint only when FCM is enabled', function (mixed $endpoint, string $reason) {
    config()->set('services.fcm.driver', 'fcm');
    config()->set('services.fcm.endpoint', $endpoint);
    config()->set('services.fcm.project_id', 'abotsari-test');
    config()->set('services.fcm.credentials', __FILE__);
    config()->set('cache.default', 'database');

    try {
        app(ProviderConfigurationValidator::class)->validate();
        $this->fail('Expected FCM endpoint validation to fail.');
    } catch (ProviderConfigurationException $exception) {
        expect($exception->getMessage())
            ->toContain('variable=FCM_ENDPOINT', "reason_code={$reason}");
        if ($endpoint !== '') {
            expect($exception->getMessage())->not->toContain((string) $endpoint);
        }
    }
})->with([
    'missing' => ['', 'required'],
    'non-HTTPS' => ['http://fcm.internal.test', 'https_url_required'],
    'malformed' => ['https://user:secret@fcm.example.test/path?token=secret', 'https_url_required'],
]);

it('rejects missing or invalid selected-provider production inputs', function (array $overrides, array $variables) {
    foreach ($overrides as $key => $value) {
        config()->set($key, $value);
    }

    try {
        app(ProviderConfigurationValidator::class)->validate();
        $this->fail('Expected selected provider validation to fail.');
    } catch (ProviderConfigurationException $exception) {
        foreach ($variables as $variable) {
            expect($exception->getMessage())->toContain("variable={$variable}");
        }
    } finally {
        config()->set('database.default', 'sqlite');
    }
})->with([
    'mysql required fields' => [[
        'database.default' => 'mysql',
        'database.connections.mysql.host' => '',
        'database.connections.mysql.password' => '',
        'database.connections.mysql.tls_ca' => '',
    ], ['DB_HOST', 'DB_PASSWORD']],
    'resend key and sender' => [[
        'mail.default' => 'resend',
        'services.resend.key' => '',
        'mail.from.address' => '',
    ], ['RESEND_API_KEY', 'MAIL_FROM_ADDRESS']],
    'fcm project and absolute ADC file' => [[
        'services.fcm.driver' => 'fcm',
        'services.fcm.project_id' => '',
        'services.fcm.credentials' => 'relative/credentials.json',
    ], ['FIREBASE_PROJECT_ID', 'GOOGLE_APPLICATION_CREDENTIALS']],
    'cloudinary split settings and adapter' => [[
        'private-files.driver' => 'cloudinary',
        'private-files.cloudinary.cloud_name' => '',
        'private-files.cloudinary.api_key' => '',
        'private-files.cloudinary.api_secret' => '',
        'private-files.cloudinary.folder' => '',
    ], ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET', 'CLOUDINARY_FOLDER']],
    'cloudinary bounds and normalized folder' => [[
        'private-files.driver' => 'cloudinary',
        'private-files.cloudinary.cloud_name' => 'cloud',
        'private-files.cloudinary.api_key' => 'key',
        'private-files.cloudinary.api_secret' => 'secret',
        'private-files.cloudinary.folder' => '../unsafe',
        'private-files.cloudinary.connect_timeout' => 0,
        'private-files.cloudinary.request_timeout' => 31,
    ], ['CLOUDINARY_FOLDER', 'CLOUDINARY_CONNECT_TIMEOUT', 'CLOUDINARY_REQUEST_TIMEOUT']],
    'unsupported private-file driver' => [[
        'private-files.driver' => 'unsupported',
    ], ['PRIVATE_FILES_DISK']],
]);

it('prints sanitized configuration-only readiness and fails when cloudinary is not configured', function () {
    config()->set('private-files.driver', 'cloudinary');
    config()->set('private-files.cloudinary.cloud_name', '');
    config()->set('private-files.cloudinary.api_key', '');
    config()->set('private-files.cloudinary.api_secret', 'must-never-appear');

    expect(collect(app(ProviderReadinessService::class)->checks())->firstWhere('component', 'private_files')['reason_code'])
        ->toBe('configuration_invalid');

    $this->artisan('providers:readiness')
        ->assertFailed()
        ->doesntExpectOutputToContain('must-never-appear')
        ->expectsOutputToContain('"component":"private_files"');
});

it('reports ready after cleaning up a local private-file probe', function () {
    Storage::fake('local');

    $this->artisan('providers:readiness')
        ->assertSuccessful()
        ->expectsOutputToContain('"component":"database","status":"ready"')
        ->expectsOutputToContain('"component":"outbox","status":"ready"');

    $this->getJson('/api/v1/readiness')
        ->assertOk()
        ->assertExactJson(['status' => 'ready']);

    expect(Storage::disk('local')->allFiles())->toBe([]);
});

it('reports local private files as unavailable when the readiness probe cannot write', function () {
    $disk = mock(FilesystemAdapter::class, function (MockInterface $mock): void {
        $mock->shouldReceive('put')->once()->andReturnFalse();
    });
    Storage::shouldReceive('disk')->once()->with('local')->andReturn($disk);

    expect((new LocalPrivateFileStore)->readiness())
        ->toBe(['component' => 'private_files', 'status' => 'not_ready', 'reason_code' => 'adapter_unavailable']);
});

it('cleans up and reports local private files as unavailable when the readiness probe cannot be verified', function () {
    $disk = mock(FilesystemAdapter::class, function (MockInterface $mock): void {
        $mock->shouldReceive('put')->once()->andReturnTrue();
        $mock->shouldReceive('exists')->once()->withArgs(fn (string $candidate): bool => str_starts_with($candidate, 'readiness/'))->andReturnFalse();
        $mock->shouldReceive('delete')->once()->withArgs(fn (string $candidate): bool => str_starts_with($candidate, 'readiness/'))->andReturnTrue();
    });
    Storage::shouldReceive('disk')->times(3)->with('local')->andReturn($disk);

    expect((new LocalPrivateFileStore)->readiness())
        ->toBe(['component' => 'private_files', 'status' => 'not_ready', 'reason_code' => 'adapter_unavailable']);
});

it('reports local private files as unavailable when the readiness probe cannot be deleted', function () {
    $disk = mock(FilesystemAdapter::class, function (MockInterface $mock): void {
        $mock->shouldReceive('put')->once()->andReturnTrue();
        $mock->shouldReceive('exists')->once()->withArgs(fn (string $candidate): bool => str_starts_with($candidate, 'readiness/'))->andReturnTrue();
        $mock->shouldReceive('delete')->once()->withArgs(fn (string $candidate): bool => str_starts_with($candidate, 'readiness/'))->andReturnFalse();
    });
    Storage::shouldReceive('disk')->times(3)->with('local')->andReturn($disk);

    expect((new LocalPrivateFileStore)->readiness())
        ->toBe(['component' => 'private_files', 'status' => 'not_ready', 'reason_code' => 'adapter_unavailable']);
});

it('allows an omitted TLS CA for selected MySQL-compatible connections', function (string $connection, mixed $tlsCa) {
    config()->set('database.default', $connection);
    config()->set("database.connections.{$connection}", [
        'host' => 'db.example.test',
        'port' => '4000',
        'database' => 'abotsari',
        'username' => 'abotsari',
        'password' => 'secret',
        'tls_ca' => $tlsCa,
    ]);

    try {
        expect(fn () => app(ProviderConfigurationValidator::class)->validate())
            ->not->toThrow(ProviderConfigurationException::class);
    } finally {
        config()->set('database.default', 'sqlite');
    }
})->with([
    'blank MySQL CA' => ['mysql', ''],
    'null MySQL CA' => ['mysql', null],
    'blank MariaDB CA' => ['mariadb', ''],
    'null MariaDB CA' => ['mariadb', null],
]);

it('validates a supplied TLS CA path for selected MySQL-compatible connections', function (string $connection, string $tlsCa, ?string $reasonCode) {
    config()->set('database.default', $connection);
    config()->set("database.connections.{$connection}", [
        'host' => 'db.example.test',
        'port' => '4000',
        'database' => 'abotsari',
        'username' => 'abotsari',
        'password' => 'secret',
        'tls_ca' => $tlsCa,
    ]);

    try {
        app(ProviderConfigurationValidator::class)->validate();
        expect($reasonCode)->toBeNull();
    } catch (ProviderConfigurationException $exception) {
        expect($reasonCode)->not->toBeNull()
            ->and($exception->getMessage())->toContain('variable=MYSQL_ATTR_SSL_CA', "reason_code={$reasonCode}")
            ->not->toContain($tlsCa);
    } finally {
        config()->set('database.default', 'sqlite');
    }
})->with(fn (): array => [
    'relative MySQL CA' => ['mysql', 'relative/ca.pem', 'absolute_path_required'],
    'unreadable MariaDB CA' => ['mariadb', sys_get_temp_dir().DIRECTORY_SEPARATOR.'missing-abotsari-ca.pem', 'file_not_readable'],
    'readable MySQL CA' => ['mysql', __FILE__, null],
]);
