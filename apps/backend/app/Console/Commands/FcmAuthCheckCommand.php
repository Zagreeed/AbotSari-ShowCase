<?php

namespace App\Console\Commands;

use App\Contracts\FcmAccessTokenProvider;
use App\Exceptions\FcmAuthenticationException;
use Illuminate\Console\Command;
use Throwable;

final class FcmAuthCheckCommand extends Command
{
    protected $signature = 'fcm:auth-check {--confirm-staging : Attest that this is an approved staging token-mint probe}';

    protected $description = 'Check whether ADC can mint an FCM-scoped token without sending a message';

    public function handle(FcmAccessTokenProvider $tokens): int
    {
        if ($this->laravel->environment('production')) {
            $this->error('fcm_auth_check_refused_production');

            return self::FAILURE;
        }
        if (! $this->option('confirm-staging')) {
            $this->error('fcm_auth_check_staging_confirmation_required');

            return self::FAILURE;
        }

        try {
            $tokens->accessToken();
            $this->info('fcm_auth_check_passed');

            return self::SUCCESS;
        } catch (FcmAuthenticationException $exception) {
            $this->error($exception->reasonCode);

            return self::FAILURE;
        } catch (Throwable) {
            $this->error('fcm_auth_check_failed');

            return self::FAILURE;
        }
    }
}
