<?php

use App\Actions\Booking\AcceptBooking;
use App\Actions\Booking\CancelBooking;
use App\Actions\Booking\ExpireBookings;
use App\Actions\Claim\CompleteClaimVerification;
use App\Actions\CourierSettlement\RecordCourierPayment;
use App\Actions\CourierSettlement\RecordCourierRecovery;
use App\Actions\CourierSettlement\RecordCourierRefusal;
use App\Actions\Credit\ConfirmCreditPurchase;
use App\Actions\DeferredCod\ConfirmDeferredCodReimbursement;
use App\Actions\DeferredCod\SubmitReimbursementReference;
use App\Actions\Parcel\ReceiveParcel;
use App\Actions\Payment\ApproveActualCodAdjustment;
use App\Actions\Payment\ConfirmCashBookingPayment;
use App\Actions\Payment\ConfirmServiceFeePayment;
use App\Actions\Payment\OpenPaymentDispute;
use App\Actions\Payment\RecordRefundSettlement;
use App\Actions\Store\UpdateStoreSettings;
use App\Enums\PaymentMethod;
use App\Enums\PaymentTransition;
use App\Models\Booking;
use App\Models\ClaimVerification;
use App\Models\DeferredCodRecord;
use App\Models\Parcel;
use App\Models\PaymentAdjustment;
use App\Models\PaymentObligation;
use App\Models\PaymentReference;
use App\Models\Store;
use App\Models\StoreCreditPurchase;
use App\Models\User;
use App\Services\Admin\AccountOversightService;
use App\Services\Admin\PricingPolicyManagementService;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Http\UploadedFile;

require dirname(__DIR__, 2).'/vendor/autoload.php';

$app = require dirname(__DIR__, 2).'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

function waitAtMysqlBarrier(?string $barrier): void
{
    if ($barrier === null) {
        return;
    }

    if (! is_dir($barrier)) {
        throw new RuntimeException('The MySQL concurrency barrier does not exist.');
    }

    file_put_contents($barrier.DIRECTORY_SEPARATOR.getmypid().'.ready', 'ready', LOCK_EX);
    $deadline = microtime(true) + 60;
    while (! is_file($barrier.DIRECTORY_SEPARATOR.'release')) {
        if (microtime(true) >= $deadline) {
            throw new RuntimeException('Timed out waiting for the MySQL concurrency barrier.');
        }

        usleep(10_000);
    }
}

[$script, $operation, $actorId, $subjectId, $key] = $argv;

try {
    $actor = User::query()->findOrFail((int) $actorId);
    match ($operation) {
        'booking-accept' => $app->make(AcceptBooking::class)->handle(
            $actor->storeOwnerProfile,
            Booking::query()->findOrFail((int) $subjectId),
            $key,
            null,
        ),
        'booking-cancel' => $app->make(CancelBooking::class)->handle(
            $actor,
            Booking::query()->findOrFail((int) $subjectId),
            'Concurrent payment-window cancellation',
            $key,
        ),
        'booking-expire' => $app->make(ExpireBookings::class)->handleDue(),
        'cash-confirm' => $app->make(ConfirmCashBookingPayment::class)->handle(
            $actor->storeOwnerProfile,
            Booking::query()->findOrFail((int) $subjectId),
            null,
            null,
            $key,
        ),
        'deferred-confirm-cash', 'deferred-confirm-digital' => (function () use ($app, $actor, $subjectId, $key, $operation): void {
            $record = DeferredCodRecord::query()->findOrFail((int) $subjectId);
            $parcel = $record->parcel;
            $digital = $operation === 'deferred-confirm-digital';
            $app->make(ConfirmDeferredCodReimbursement::class)->handle(
                $actor->storeOwnerProfile,
                $parcel->booking,
                $parcel,
                $digital ? PaymentMethod::Gcash : PaymentMethod::Cash,
                $digital ? 'MYSQL-DEFERRED-REFERENCE' : null,
                $key,
            );
        })(),
        'deferred-submit-digital' => (function () use ($app, $actor, $subjectId, $key): void {
            $record = DeferredCodRecord::query()->findOrFail((int) $subjectId);
            $parcel = $record->parcel;
            $app->make(SubmitReimbursementReference::class)->handle(
                $actor,
                $parcel->booking,
                $parcel,
                PaymentMethod::Gcash,
                'MYSQL-DEFERRED-REFERENCE',
                null,
                $key,
            );
        })(),
        'parcel-receive' => (function () use ($app, $actor, $subjectId, $key, $argv): void {
            $parcel = Parcel::query()->findOrFail((int) $subjectId);
            $app->make(ReceiveParcel::class)->handle(
                $actor->storeOwnerProfile,
                $parcel->booking,
                $parcel,
                new UploadedFile($argv[5], 'receipt.png', 'image/png', null, true),
                $key,
            );
        })(),
        'courier-payment' => (function () use ($app, $actor, $subjectId, $key): void {
            $parcel = Parcel::query()->findOrFail((int) $subjectId);
            $app->make(RecordCourierPayment::class)->handle($actor->storeOwnerProfile, $parcel->booking, $parcel, (string) $parcel->cod_amount, null, null, $key);
        })(),
        'courier-refusal' => (function () use ($app, $actor, $subjectId, $key): void {
            $parcel = Parcel::query()->findOrFail((int) $subjectId);
            $app->make(RecordCourierRefusal::class)->handle($actor->storeOwnerProfile, $parcel->booking, $parcel, 'Concurrent courier refusal.', null, $key);
        })(),
        'courier-recovery' => (function () use ($app, $actor, $subjectId, $key): void {
            $parcel = Parcel::query()->findOrFail((int) $subjectId);
            $app->make(RecordCourierRecovery::class)->handle($actor->storeOwnerProfile, $parcel->booking, $parcel, 'Concurrent courier recovery.', null, $key);
        })(),
        'payment-confirm' => $app->make(ConfirmServiceFeePayment::class)->handle(
            $actor,
            PaymentReference::query()->findOrFail((int) $subjectId),
            $key,
        ),
        'refund-record' => (function () use ($app, $actor, $subjectId, $key): void {
            $obligation = PaymentObligation::query()->findOrFail((int) $subjectId);
            $app->make(RecordRefundSettlement::class)->handle(
                $actor->storeOwnerProfile,
                $obligation->booking,
                PaymentMethod::Cash,
                null,
                null,
                [['payment_obligation_id' => $obligation->id, 'amount' => $obligation->amount]],
                $key,
            );
        })(),
        'adjustment-approve' => (function () use ($app, $actor, $subjectId, $key): void {
            $adjustment = PaymentAdjustment::query()->findOrFail((int) $subjectId);
            $app->make(ApproveActualCodAdjustment::class)->handle($actor, $adjustment->booking, $adjustment, $key);
        })(),
        'dispute-open-adjustment' => (function () use ($app, $actor, $subjectId, $key): void {
            $adjustment = PaymentAdjustment::query()->findOrFail((int) $subjectId);
            $app->make(OpenPaymentDispute::class)->handle(
                $actor,
                $adjustment->booking,
                PaymentTransition::Receipt,
                'Concurrent adjustment dispute evidence.',
                ['parcel_id' => $adjustment->parcel_id, 'payment_adjustment_id' => $adjustment->id],
                null,
                $key,
            );
        })(),
        'claim-complete' => (function () use ($app, $actor, $subjectId, $key, $argv): void {
            waitAtMysqlBarrier($argv[5] ?? null);
            $app->make(CompleteClaimVerification::class)->handle(
                $actor->storeOwnerProfile,
                ClaimVerification::query()->findOrFail((int) $subjectId),
                $key,
            );
        })(),
        'credit-confirm' => $app->make(ConfirmCreditPurchase::class)->handle(
            StoreCreditPurchase::query()->findOrFail((int) $subjectId),
            'pay_concurrent',
            'gcash',
        ),
        'account-deactivate' => $app->make(AccountOversightService::class)->deactivate(
            $actor,
            User::query()->findOrFail((int) $subjectId),
            'Concurrent administrator deactivation',
            $key,
        ),
        // Raises both minimums above the store's fees, so the race below must end clamped.
        'pricing-policy-save' => $app->make(PricingPolicyManagementService::class)->save($actor, [
            'small_fee_min' => '30.00', 'small_fee_max' => '40.00', 'small_fee_default' => '30.00',
            'medium_fee_min' => '40.00', 'medium_fee_max' => '60.00', 'medium_fee_default' => '40.00',
            'conversion_rate_min' => '0.00', 'conversion_rate_max' => '5.00', 'conversion_rate_default' => '2.00',
            'deferred_premium_rate_min' => '0.00', 'deferred_premium_rate_max' => '5.00', 'deferred_premium_rate_default' => '3.00',
            'welcome_credits' => 5,
        ], 'Concurrent policy save', $key),
        // Valid under the launch policy only, as if the request validated before the policy save.
        'store-settings-update' => $app->make(UpdateStoreSettings::class)->handle($actor, Store::query()->findOrFail((int) $subjectId), [
            'small_parcel_fee' => '25.00', 'medium_parcel_fee' => '35.00', 'max_parcel_capacity' => 5,
            'deferred_cod_enabled' => false, 'max_deferred_cod_amount' => '0.00', 'deferred_cod_premium_rate' => '0.00',
            'digital_cod_prefunding_enabled' => false, 'cod_conversion_enabled' => false, 'cod_conversion_rate' => '0.00',
            'max_digital_cod_amount' => '0.00', 'mixed_cod_funding_enabled' => false,
            'operating_hours' => array_map(fn (int $weekday): array => ['weekday' => $weekday, 'is_closed' => false, 'opens_at' => '08:00', 'closes_at' => '18:00'], range(1, 7)),
            'payment_methods' => [['method' => 'cash', 'is_enabled' => true]],
        ]),
        default => throw new RuntimeException('Unknown concurrency operation.'),
    };
    exit(0);
} catch (Throwable $exception) {
    fwrite(STDERR, $exception::class.': '.$exception->getMessage());
    exit(1);
}
