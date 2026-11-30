<?php

namespace App\Providers;

use App\Contracts\CloudinaryClient;
use App\Contracts\FcmAccessTokenProvider;
use App\Contracts\PrivateFileStore;
use App\Contracts\PushGateway;
use App\Enums\UserRole;
use App\Models\Booking;
use App\Models\ClaimVerification;
use App\Models\CourierSettlement;
use App\Models\Notification;
use App\Models\Parcel;
use App\Models\PaymentReference;
use App\Models\PricingPolicy;
use App\Models\Rating;
use App\Models\Store;
use App\Models\User;
use App\Policies\BookingPolicy;
use App\Policies\ClaimVerificationPolicy;
use App\Policies\CourierSettlementPolicy;
use App\Policies\NotificationPolicy;
use App\Policies\ParcelPolicy;
use App\Policies\PaymentReferencePolicy;
use App\Policies\PricingPolicyPolicy;
use App\Policies\RatingPolicy;
use App\Policies\StorePolicy;
use App\Services\Files\CloudinaryPrivateFileStore;
use App\Services\Files\CloudinarySdkClient;
use App\Services\Files\LocalPrivateFileStore;
use App\Services\Files\PrivateFileStoreManager;
use App\Services\Providers\ProviderConfigurationValidator;
use App\Services\Push\FcmPushGateway;
use App\Services\Push\GoogleFcmAccessTokenProvider;
use App\Services\Push\NullPushGateway;
use App\Support\Mail\IdempotentResendClient;
use GuzzleHttp\Client as GuzzleClient;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Contracts\Validation\UncompromisedVerifier;
use Illuminate\Foundation\Console\ServeCommand;
use Illuminate\Http\Client\Factory as HttpFactory;
use Illuminate\Http\Request;
use Illuminate\Mail\Transport\ResendTransport;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\NotPwnedVerifier;
use Illuminate\Validation\Rules\Password;
use Resend\Transporters\HttpTransporter;
use Resend\ValueObjects\ApiKey;
use Resend\ValueObjects\Transporter\BaseUri;
use Resend\ValueObjects\Transporter\Headers;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Keep the external password check within the mobile client's request deadline.
        $this->app->singleton(UncompromisedVerifier::class, fn ($app) => new NotPwnedVerifier(
            $app->make(HttpFactory::class), 3,
        ));
        $this->app->singleton(CloudinaryClient::class, fn () => new CloudinarySdkClient(
            (string) config('private-files.cloudinary.cloud_name'),
            (string) config('private-files.cloudinary.api_key'),
            (string) config('private-files.cloudinary.api_secret'),
            (int) config('private-files.cloudinary.connect_timeout', 3),
            (int) config('private-files.cloudinary.request_timeout', 15),
        ));
        $this->app->singleton(PrivateFileStore::class, fn () => new PrivateFileStoreManager([
            'local' => new LocalPrivateFileStore,
            'cloudinary' => new CloudinaryPrivateFileStore(
                $this->app->make(CloudinaryClient::class),
                (string) config('private-files.cloudinary.folder', 'abotsari/local'),
                (int) config('private-files.cloudinary.attempts', 3),
                (int) config('private-files.cloudinary.maximum_bytes', 5 * 1024 * 1024),
            ),
        ]));
        $this->app->singleton(FcmAccessTokenProvider::class, fn () => new GoogleFcmAccessTokenProvider(
            (int) config('services.fcm.connect_timeout', 3),
            (int) config('services.fcm.request_timeout', 10),
        ));
        $this->app->bind(PushGateway::class, fn () => config('services.fcm.driver') === 'fcm' ? $this->app->make(FcmPushGateway::class) : new NullPushGateway);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Mail::extend('resend', function (array $config): ResendTransport {
            $apiKey = ApiKey::from((string) ($config['key'] ?? config('services.resend.key')));
            $baseUri = BaseUri::from((string) $config['base_uri']);
            $client = new GuzzleClient($config['client'] ?? []);

            return new ResendTransport(new IdempotentResendClient(new HttpTransporter(
                $client,
                $baseUri,
                Headers::withAuthorization($apiKey),
            )));
        });

        if ($this->app->environment('production')) {
            $this->app->make(ProviderConfigurationValidator::class)->validate();
        }
        // `artisan serve` drops env vars not on this list from the PHP server it starts. Without
        // TEMP/TMP, PHP on Windows falls back to C:\Windows for upload temp files and every upload fails.
        if ($this->app->runningInConsole()) {
            ServeCommand::$passthroughVariables = [...ServeCommand::$passthroughVariables, 'TEMP', 'TMP'];
        }
        Gate::policy(Booking::class, BookingPolicy::class);
        Gate::policy(Parcel::class, ParcelPolicy::class);
        Gate::policy(Notification::class, NotificationPolicy::class);
        Gate::policy(ClaimVerification::class, ClaimVerificationPolicy::class);
        Gate::policy(CourierSettlement::class, CourierSettlementPolicy::class);
        Gate::policy(Store::class, StorePolicy::class);
        Gate::policy(PaymentReference::class, PaymentReferencePolicy::class);
        Gate::policy(Rating::class, RatingPolicy::class);
        Gate::policy(PricingPolicy::class, PricingPolicyPolicy::class);
        Password::defaults(fn (): Password => Password::min(8)->letters()->numbers()->uncompromised());
        // The bridge page (routes/web.php) hands these to the app; `actor` only themes the reset screen.
        ResetPassword::createUrlUsing(fn (User $user, string $token): string => rtrim((string) config('app.url'), '/').'/reset-password?'.http_build_query([
            'token' => $token,
            'email' => $user->email,
            'actor' => $user->role === UserRole::StoreOwner ? 'store-owner' : 'shopper',
        ]));
        RateLimiter::for('admin-login', function (Request $request): array {
            $email = strtolower(trim($this->rateLimitKeyComponent($request->input('email'))));

            return [
                Limit::perMinute(10)->by('admin-login-ip:'.$request->ip()),
                Limit::perMinute(5)->by('admin-login-email:'.$email.'|'.$request->ip()),
                Limit::perMinute(20)->by('admin-login-email:'.$email),
            ];
        });
        RateLimiter::for('admin-verify-otp', function (Request $request): array {
            $challengeId = $this->rateLimitKeyComponent($request->input('challenge_id'));

            return [
                Limit::perMinute(20)->by('admin-otp-ip:'.$request->ip()),
                Limit::perMinute(10)->by('admin-otp-challenge:'.$challengeId),
            ];
        });
        RateLimiter::for('booking-qr-scans', function (Request $request): array {
            $ownerId = $request->user()?->storeOwnerProfile?->id ?? 'unknown';

            return [
                Limit::perMinute(30)->by('booking-qr-owner:'.$ownerId),
                Limit::perMinute(60)->by('booking-qr-ip:'.$request->ip()),
            ];
        });
        RateLimiter::for('private-file-uploads', function (Request $request): array {
            return [
                Limit::perMinute(10)->by('private-file-user:'.($request->user()?->id ?? 'unknown')),
                Limit::perMinute(30)->by('private-file-ip:'.$request->ip()),
            ];
        });
    }

    private function rateLimitKeyComponent(mixed $value): string
    {
        return is_scalar($value) ? (string) $value : 'invalid';
    }
}
