<?php

use App\Actions\Booking\AcceptBooking;
use App\Actions\DeferredCod\ConfirmDeferredCodReimbursement;
use App\Enums\AdjustmentStatus;
use App\Enums\AdjustmentType;
use App\Enums\BookingStatus;
use App\Enums\ClaimCredentialStatus;
use App\Enums\ClaimVerificationResult;
use App\Enums\CodFundingMode;
use App\Enums\CourierSettlementFundingSource;
use App\Enums\CourierSettlementStatus;
use App\Enums\CreditLedgerEntryType;
use App\Enums\CreditPurchaseStatus;
use App\Enums\ParcelStatus;
use App\Enums\PaymentDirection;
use App\Enums\PaymentDueStage;
use App\Enums\PaymentMethod;
use App\Enums\PaymentObligationType;
use App\Enums\PaymentPurpose;
use App\Enums\PaymentStatus;
use App\Enums\UserRole;
use App\Exceptions\BusinessRuleException;
use App\Models\Booking;
use App\Models\ClaimCredential;
use App\Models\ClaimVerification;
use App\Models\ConfirmedPaymentReferenceClaim;
use App\Models\CourierSettlement;
use App\Models\DeferredCodRecord;
use App\Models\Notification;
use App\Models\Parcel;
use App\Models\PaymentAdjustment;
use App\Models\PaymentAllocation;
use App\Models\PaymentAllocationIntent;
use App\Models\PaymentObligation;
use App\Models\PaymentReceiverSnapshot;
use App\Models\PaymentReference;
use App\Models\PricingPolicy;
use App\Models\Store;
use App\Models\StoreCreditLedgerEntry;
use App\Models\StoreCreditPurchase;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Symfony\Component\Process\Process;

uses()->group('mysql-concurrency');

const MYSQL_CONCURRENCY_WORKER_TIMEOUT_SECONDS = 120;
const MYSQL_CONCURRENCY_BARRIER_TIMEOUT_SECONDS = 60;

beforeEach(function (): void {
    if (config('database.default') === 'mysql' && ! ($GLOBALS['abotsari_mysql_concurrency_migrated'] ?? false)) {
        $this->artisan('migrate:fresh', ['--force' => true])->assertSuccessful();
        $GLOBALS['abotsari_mysql_concurrency_migrated'] = true;
    }
});

function runMysqlWorkers(
    string $operation,
    User $actor,
    int $subjectId,
    string $key,
    ?string $file = null,
    ?int $secondSubjectId = null,
    ?string $secondKey = null,
): void {
    $command = function (int $workerSubjectId, string $workerKey) use ($operation, $actor, $file): array {
        $arguments = [PHP_BINARY, base_path('tests/Support/mysql_concurrency_worker.php'), $operation, (string) $actor->id, (string) $workerSubjectId, $workerKey];
        if ($file !== null) {
            $arguments[] = $file;
        }

        return $arguments;
    };
    $first = new Process($command($subjectId, $key), base_path(), timeout: MYSQL_CONCURRENCY_WORKER_TIMEOUT_SECONDS);
    $second = new Process($command($secondSubjectId ?? $subjectId, $secondKey ?? $key), base_path(), timeout: MYSQL_CONCURRENCY_WORKER_TIMEOUT_SECONDS);
    $first->start();
    $second->start();
    $first->wait();
    $second->wait();

    expect($first->isSuccessful())->toBeTrue($first->getErrorOutput())
        ->and($second->isSuccessful())->toBeTrue($second->getErrorOutput());
}

function mysqlWorker(string $operation, User $actor, int $subjectId, string $key, ?string $file = null): Process
{
    $arguments = [PHP_BINARY, base_path('tests/Support/mysql_concurrency_worker.php'), $operation, (string) $actor->id, (string) $subjectId, $key];
    if ($file !== null) {
        $arguments[] = $file;
    }

    return new Process($arguments, base_path(), timeout: MYSQL_CONCURRENCY_WORKER_TIMEOUT_SECONDS);
}

function mysqlPendingBooking(Store $store, PaymentMethod $method = PaymentMethod::Cash): Booking
{
    $booking = Booking::factory()->create([
        'store_id' => $store->id,
        'booking_type' => 'pre_scheduled',
        'status' => BookingStatus::Pending,
        'payment_method' => $method,
        'payment_status' => PaymentStatus::Pending,
        'payment_workflow_version' => 2,
    ]);
    Parcel::factory()->create([
        'booking_id' => $booking->id,
        'position' => 1,
        'is_cod' => false,
        'cod_amount' => '0.00',
        'cod_funding_mode' => CodFundingMode::None,
        'digital_cod_amount' => '0.00',
        'cash_cod_amount' => '0.00',
        'cod_conversion_rate' => '0.00',
        'cod_conversion_fee' => '0.00',
        'digital_expected_total' => '0.00',
        'cash_expected_total' => '0.00',
        'expected_from' => now('Asia/Manila')->addDay()->toDateString(), 'expected_until' => now('Asia/Manila')->addDays(3)->toDateString(),
        'reservation_expires_at' => null,
    ]);

    return $booking;
}

it('serializes concurrent acceptance of every parcel in a booking', function () {
    $store = Store::factory()->create();
    $booking = mysqlPendingBooking($store);
    Parcel::factory()->create([
        'booking_id' => $booking->id,
        'position' => 2,
        'is_cod' => false,
        'cod_amount' => '0.00',
        'cod_funding_mode' => CodFundingMode::None,
        'digital_cod_amount' => '0.00',
        'cash_cod_amount' => '0.00',
        'cod_conversion_rate' => '0.00',
        'cod_conversion_fee' => '0.00',
        'digital_expected_total' => '0.00',
        'cash_expected_total' => '0.00',
        'expected_from' => now('Asia/Manila')->addDay()->toDateString(), 'expected_until' => now('Asia/Manila')->addDays(3)->toDateString(),
    ]);
    $first = mysqlWorker('booking-accept', $store->owner->user, $booking->id, 'mysql-bulk-accept-first');
    $second = mysqlWorker('booking-accept', $store->owner->user, $booking->id, 'mysql-bulk-accept-second');
    $first->start();
    $second->start();
    $first->wait();
    $second->wait();

    expect(collect([$first, $second])->filter(fn (Process $process): bool => $process->isSuccessful())->count())->toBe(1)
        ->and($booking->fresh()->status)->toBe(BookingStatus::PaymentRequired)
        ->and($store->fresh()->settings->reserved_parcel_count)->toBe(2)
        ->and($booking->parcels()->whereNotNull('reservation_expires_at')->count())->toBe(0)
        ->and($booking->paymentObligations()->count())->toBe(1)
        ->and($booking->events()->where('event_type', 'booking.accepted')->count())->toBe(1)
        ->and(Notification::query()->where('booking_id', $booking->id)->where('type', 'booking.accepted')->count())->toBe(1);
})->skip(fn (): bool => config('database.default') !== 'mysql', 'MySQL concurrency suite only.');

function mysqlAdministrator(): User
{
    $user = User::factory()->administrator()->create();
    $user->administratorProfile()->create(['mfa_required' => true]);

    return $user;
}

it('serializes concurrent receipt of the final parcel credit', function () {
    $store = Store::factory()->create();
    $store->creditLedgerEntries()->delete();
    StoreCreditLedgerEntry::create([
        'store_id' => $store->id, 'actor_user_id' => $store->owner->user_id,
        'entry_type' => CreditLedgerEntryType::AdjustmentCredit, 'delta' => 1,
        'source_key' => "mysql-final-credit:{$store->id}", 'occurred_at' => now(),
    ]);
    $booking = Booking::factory()->create(['store_id' => $store->id, 'status' => BookingStatus::Active]);
    $parcel = Parcel::factory()->create([
        'booking_id' => $booking->id,
        'status' => ParcelStatus::Pending,
        'reservation_expires_at' => now()->addHour(),
    ]);
    $store->settings()->update(['reserved_parcel_count' => 1, 'current_parcel_count' => 0]);
    $photo = UploadedFile::fake()->image('mysql-receipt.png', 32, 32);

    $first = mysqlWorker('parcel-receive', $store->owner->user, $parcel->id, 'mysql-final-credit-receipt', $photo->getRealPath());
    $second = mysqlWorker('parcel-receive', $store->owner->user, $parcel->id, 'mysql-final-credit-receipt-second', $photo->getRealPath());
    $first->start();
    $second->start();
    $first->wait();
    $second->wait();

    $workers = collect([$first, $second]);

    expect($workers->filter(fn (Process $process): bool => $process->isSuccessful())->count())->toBe(1)
        ->and($workers->first(fn (Process $process): bool => ! $process->isSuccessful())->getErrorOutput())->toContain(BusinessRuleException::class)
        ->and(StoreCreditLedgerEntry::query()->where('source_key', "parcel-receipt:{$parcel->id}")->count())->toBe(1)
        ->and($store->fresh()->settings->reserved_parcel_count)->toBe(0)
        ->and($store->fresh()->settings->current_parcel_count)->toBe(1)
        ->and($booking->events()->where('event_type', 'parcel.received')->count())->toBe(1)
        ->and(Notification::query()->where('booking_id', $booking->id)->where('type', 'parcel.received')->count())->toBe(1);
})->skip(fn (): bool => config('database.default') !== 'mysql', 'MySQL concurrency suite only.');

it('serializes concurrent service-fee confirmation', function () {
    $store = Store::factory()->create();
    $booking = mysqlPendingBooking($store);
    app(AcceptBooking::class)->handle($store->owner, $booking, 'mysql-payment-accept');
    $payment = $booking->paymentReferences()->where('status', PaymentStatus::CashDue)->firstOrFail();

    runMysqlWorkers('payment-confirm', $store->owner->user, $payment->id, 'mysql-payment-confirm');

    expect($payment->fresh()->status)->toBe(PaymentStatus::Confirmed)
        ->and($booking->fresh()->status)->toBe(BookingStatus::Active)
        ->and($booking->parcels()->whereNotNull('reservation_expires_at')->count())->toBe(1)
        ->and(PaymentAllocation::query()->where('payment_reference_id', $payment->id)->count())->toBe(1)
        ->and($booking->events()->where('event_type', 'payment.reference.confirmed')->count())->toBe(1)
        ->and($booking->events()->where('event_type', 'booking.activated')->count())->toBe(1);
})->skip(fn (): bool => config('database.default') !== 'mysql', 'MySQL concurrency suite only.');

it('enforces one confirmed canonical reference claim during concurrent cross-booking confirmation', function () {
    $store = Store::factory()->create();
    $store->paymentMethods()->create(['method' => 'gcash', 'is_enabled' => true, 'account_identifier' => 'mysql-duplicate-wallet']);
    $bookings = collect([mysqlPendingBooking($store, PaymentMethod::Gcash), mysqlPendingBooking($store, PaymentMethod::Gcash)]);
    $payments = $bookings->map(function (Booking $booking, int $index) use ($store): PaymentReference {
        app(AcceptBooking::class)->handle($store->owner, $booking, "mysql-duplicate-accept-{$index}");
        $obligation = $booking->paymentObligations()->where('payment_method', PaymentMethod::Gcash)->firstOrFail();
        $payment = PaymentReference::factory()->create([
            'booking_id' => $booking->id, 'submitted_by_user_id' => $booking->shopper->user_id,
            'amount' => $obligation->amount, 'expected_amount' => $obligation->amount,
            'external_reference' => $index === 0 ? 'RACE  REF' : ' race ref ', 'status' => PaymentStatus::Submitted,
        ]);
        PaymentAllocationIntent::factory()->create([
            'payment_reference_id' => $payment->id, 'payment_obligation_id' => $obligation->id, 'amount' => $obligation->amount,
        ]);

        return $payment;
    });
    $first = mysqlWorker('payment-confirm', $store->owner->user, $payments[0]->id, 'mysql-duplicate-confirm-first');
    $second = mysqlWorker('payment-confirm', $store->owner->user, $payments[1]->id, 'mysql-duplicate-confirm-second');
    $first->start();
    $second->start();
    $first->wait();
    $second->wait();

    expect(collect([$first, $second])->filter(fn (Process $process): bool => $process->isSuccessful())->count())->toBe(1)
        ->and(ConfirmedPaymentReferenceClaim::query()->count())->toBe(1);
})->skip(fn (): bool => config('database.default') !== 'mysql', 'MySQL concurrency suite only.');

it('locks deferred reimbursement to exactly one method during simultaneous cash and digital confirmation', function () {
    $store = Store::factory()->create();
    $booking = Booking::factory()->create([
        'store_id' => $store->id,
        'booking_type' => 'on_demand',
        'status' => BookingStatus::Active,
        'payment_workflow_version' => 2,
    ]);
    $parcel = Parcel::factory()->create([
        'booking_id' => $booking->id,
        'status' => ParcelStatus::Received,
        'is_cod' => true,
        'cod_amount' => '800.00',
    ]);
    $record = DeferredCodRecord::create([
        'parcel_id' => $parcel->id,
        'cod_amount' => '800.00',
        'max_coverage' => '1000.00',
        'currency' => 'PHP',
        'conversion_enabled_snapshot' => true,
        'conversion_rate_snapshot' => '2.00',
        'digital_conversion_fee' => '16.00',
        'digital_reimbursement_total' => '816.00',
        'status' => 'paid_by_store',
        'accepted_at' => now(),
        'paid_by_store_at' => now(),
    ]);
    PaymentReceiverSnapshot::factory()->create([
        'booking_id' => $booking->id,
        'provider' => PaymentMethod::Gcash,
    ]);
    PaymentObligation::factory()->create([
        'booking_id' => $booking->id,
        'parcel_id' => $parcel->id,
        'obligation_type' => PaymentObligationType::DeferredCodReimbursement,
        'direction' => PaymentDirection::Inbound,
        'due_stage' => PaymentDueStage::Claim,
        'payment_method' => null,
        'payment_receiver_snapshot_id' => null,
        'amount' => '800.00',
        'source_key' => "v2:{$booking->id}:deferred:{$record->id}",
    ]);
    $cash = mysqlWorker('deferred-confirm-cash', $store->owner->user, $record->id, 'mysql-deferred-cash');
    $digital = mysqlWorker('deferred-submit-digital', $booking->shopper->user, $record->id, 'mysql-deferred-digital');
    $cash->start();
    $digital->start();
    $cash->wait();
    $digital->wait();

    expect(collect([$cash, $digital])->filter(fn (Process $process): bool => $process->isSuccessful())->count())->toBe(1);

    $record->refresh();
    if ($record->reimbursement_method === PaymentMethod::Gcash) {
        app(ConfirmDeferredCodReimbursement::class)->handle(
            $store->owner,
            $booking,
            $parcel,
            PaymentMethod::Gcash,
            'MYSQL-DEFERRED-REFERENCE',
            'mysql-deferred-finish',
        );
    }

    expect($record->fresh()->status->value)->toBe('reimbursed')
        ->and($record->fresh()->reimbursement_method)->not->toBeNull()
        ->and(PaymentAllocation::query()->whereHas('obligation', fn ($query) => $query->where('parcel_id', $parcel->id)->where('due_stage', PaymentDueStage::Claim))->count())->toBeIn([1, 2]);
})->skip(fn (): bool => config('database.default') !== 'mysql', 'MySQL concurrency suite only.');

it('prevents competing full allocation plans from over-allocating one obligation', function () {
    $store = Store::factory()->create();
    $store->paymentMethods()->create(['method' => 'gcash', 'is_enabled' => true, 'account_identifier' => 'mysql-allocation-wallet']);
    $booking = mysqlPendingBooking($store, PaymentMethod::Gcash);
    app(AcceptBooking::class)->handle($store->owner, $booking, 'mysql-allocation-accept');
    $obligation = $booking->paymentObligations()->where('payment_method', PaymentMethod::Gcash)->firstOrFail();
    $payments = collect([1, 2])->map(function (int $number) use ($booking, $obligation): PaymentReference {
        $payment = PaymentReference::factory()->create([
            'booking_id' => $booking->id, 'submitted_by_user_id' => $booking->shopper->user_id,
            'amount' => $obligation->amount, 'expected_amount' => $obligation->amount,
            'external_reference' => "MYSQL-ALLOCATION-{$number}", 'status' => PaymentStatus::Submitted,
        ]);
        PaymentAllocationIntent::factory()->create([
            'payment_reference_id' => $payment->id, 'payment_obligation_id' => $obligation->id, 'amount' => $obligation->amount,
        ]);

        return $payment;
    });
    $first = mysqlWorker('payment-confirm', $store->owner->user, $payments[0]->id, 'mysql-allocation-first');
    $second = mysqlWorker('payment-confirm', $store->owner->user, $payments[1]->id, 'mysql-allocation-second');
    $first->start();
    $second->start();
    $first->wait();
    $second->wait();

    expect(collect([$first, $second])->filter(fn (Process $process): bool => $process->isSuccessful())->count())->toBe(1)
        ->and((float) PaymentAllocation::query()->where('payment_obligation_id', $obligation->id)->sum('amount'))->toBe((float) $obligation->amount);
})->skip(fn (): bool => config('database.default') !== 'mysql', 'MySQL concurrency suite only.');

it('replays concurrent refund settlement without duplicate payout allocation', function () {
    $store = Store::factory()->create();
    $booking = Booking::factory()->create(['store_id' => $store->id, 'status' => BookingStatus::Cancelled]);
    $obligation = PaymentObligation::factory()->create([
        'booking_id' => $booking->id, 'direction' => PaymentDirection::Outbound,
        'due_stage' => PaymentDueStage::AdjustmentResolution, 'obligation_type' => PaymentObligationType::Refund,
        'payment_method' => PaymentMethod::Cash, 'amount' => '25.00',
    ]);

    runMysqlWorkers('refund-record', $store->owner->user, $obligation->id, 'mysql-refund-replay');

    expect(PaymentAllocation::query()->where('payment_obligation_id', $obligation->id)->count())->toBe(1)
        ->and($booking->paymentReferences()->where('purpose', PaymentPurpose::Refund)->count())->toBe(1);
})->skip(fn (): bool => config('database.default') !== 'mysql', 'MySQL concurrency suite only.');

it('serializes adjustment approval against dispute opening', function () {
    $store = Store::factory()->create();
    $booking = Booking::factory()->create(['store_id' => $store->id, 'status' => BookingStatus::Active, 'payment_workflow_version' => 2]);
    $parcel = Parcel::factory()->create([
        'booking_id' => $booking->id, 'is_cod' => true, 'cod_amount' => '100.00',
        'digital_payment_provider' => PaymentMethod::Gcash, 'digital_cod_amount' => '100.00', 'cash_cod_amount' => '0.00',
        'cod_conversion_rate' => '2.00', 'cod_conversion_fee' => '2.00',
    ]);
    $adjustment = PaymentAdjustment::factory()->create([
        'booking_id' => $booking->id, 'parcel_id' => $parcel->id, 'created_by_user_id' => $store->owner->user_id,
        'status' => AdjustmentStatus::Proposed, 'original_cod_amount' => '100.00', 'revised_cod_amount' => '110.00',
        'revised_digital_cod_amount' => '110.00', 'revised_cash_cod_amount' => '0.00',
        'revised_conversion_rate' => '2.00', 'revised_conversion_fee' => '2.20',
    ]);
    $approval = mysqlWorker('adjustment-approve', $booking->shopper->user, $adjustment->id, 'mysql-adjustment-approve');
    $dispute = mysqlWorker('dispute-open-adjustment', $store->owner->user, $adjustment->id, 'mysql-adjustment-dispute');
    $approval->start();
    $dispute->start();
    $approval->wait();
    $dispute->wait();

    expect($approval->isSuccessful())->toBeTrue($approval->getErrorOutput())
        ->and($dispute->isSuccessful())->toBeTrue($dispute->getErrorOutput())
        ->and($booking->paymentDisputes()->count())->toBe(1)
        ->and($adjustment->obligations()->count())->toBeGreaterThan(0);
})->skip(fn (): bool => config('database.default') !== 'mysql', 'MySQL concurrency suite only.');

it('serializes refund settlement against parcel receipt gating', function () {
    $store = Store::factory()->create();
    $booking = Booking::factory()->create(['store_id' => $store->id, 'status' => BookingStatus::Active, 'payment_workflow_version' => 2]);
    $parcel = Parcel::factory()->create(['booking_id' => $booking->id, 'status' => ParcelStatus::Pending, 'reservation_expires_at' => now()->addHour()]);
    $adjustment = PaymentAdjustment::factory()->create([
        'booking_id' => $booking->id, 'parcel_id' => $parcel->id, 'created_by_user_id' => $store->owner->user_id,
        'adjustment_type' => AdjustmentType::CodDecrease, 'status' => AdjustmentStatus::ShopperApproved,
    ]);
    $refund = PaymentObligation::factory()->create([
        'booking_id' => $booking->id, 'parcel_id' => $parcel->id, 'payment_adjustment_id' => $adjustment->id,
        'direction' => PaymentDirection::Outbound, 'due_stage' => PaymentDueStage::AdjustmentResolution,
        'obligation_type' => PaymentObligationType::Refund, 'payment_method' => PaymentMethod::Cash, 'amount' => '5.00',
    ]);
    $store->settings()->update(['reserved_parcel_count' => 1]);
    $photo = UploadedFile::fake()->image('mysql-settlement-receipt.png', 32, 32);
    $settlement = mysqlWorker('refund-record', $store->owner->user, $refund->id, 'mysql-settlement-receipt-refund');
    $receipt = mysqlWorker('parcel-receive', $store->owner->user, $parcel->id, 'mysql-settlement-receipt-photo', $photo->getRealPath());
    $settlement->start();
    $receipt->start();
    $settlement->wait();
    $receipt->wait();

    expect($settlement->isSuccessful())->toBeTrue($settlement->getErrorOutput())
        ->and($adjustment->fresh()->status)->toBe(AdjustmentStatus::Resolved)
        ->and($parcel->fresh()->status === ParcelStatus::Received || ! $receipt->isSuccessful())->toBeTrue();
})->skip(fn (): bool => config('database.default') !== 'mysql', 'MySQL concurrency suite only.');

it('keeps a timely submitted digital payment paused during confirmation versus expiry', function () {
    $store = Store::factory()->create();
    $store->paymentMethods()->create([
        'method' => PaymentMethod::Gcash,
        'is_enabled' => true,
        'account_identifier' => 'mysql-gcash-receiver',
    ]);
    $booking = mysqlPendingBooking($store, PaymentMethod::Gcash);
    app(AcceptBooking::class)->handle($store->owner, $booking, 'mysql-review-accept');
    $payment = PaymentReference::create([
        'booking_id' => $booking->id,
        'purpose' => PaymentPurpose::BookingPayment,
        'submitted_by_user_id' => $booking->shopper->user_id,
        'payment_method' => PaymentMethod::Gcash,
        'amount' => $booking->service_fee,
        'currency' => 'PHP',
        'external_reference' => 'MYSQL-REVIEW-RACE',
        'status' => PaymentStatus::Submitted,
        'submitted_at' => now(),
    ]);
    $booking->update(['payment_due_at' => now()->subSecond(), 'payment_review_paused_at' => now(), 'payment_review_reference_id' => $payment->id]);

    $confirmation = mysqlWorker('payment-confirm', $store->owner->user, $payment->id, 'mysql-review-confirm');
    $expiry = mysqlWorker('booking-expire', $store->owner->user, $booking->id, 'mysql-review-expire');
    $confirmation->start();
    $expiry->start();
    $confirmation->wait();
    $expiry->wait();

    expect($confirmation->isSuccessful())->toBeTrue($confirmation->getErrorOutput())
        ->and($expiry->isSuccessful())->toBeTrue($expiry->getErrorOutput())
        ->and($booking->fresh()->status)->toBe(BookingStatus::Active)
        ->and(PaymentAllocation::query()->where('payment_reference_id', $payment->id)->count())->toBe(1);
})->skip(fn (): bool => config('database.default') !== 'mysql', 'MySQL concurrency suite only.');

it('releases a payment reservation once during cancellation versus expiry', function () {
    $store = Store::factory()->create();
    $booking = mysqlPendingBooking($store);
    app(AcceptBooking::class)->handle($store->owner, $booking, 'mysql-cancel-expire-accept');
    $booking->update(['payment_due_at' => now()->subSecond()]);

    $cancellation = mysqlWorker('booking-cancel', $booking->shopper->user, $booking->id, 'mysql-concurrent-cancel');
    $expiry = mysqlWorker('booking-expire', $store->owner->user, $booking->id, 'mysql-concurrent-expire');
    $cancellation->start();
    $expiry->start();
    $cancellation->wait();
    $expiry->wait();

    expect(collect([$cancellation, $expiry])->filter(fn (Process $process): bool => $process->isSuccessful())->count())->toBeGreaterThanOrEqual(1)
        ->and($booking->fresh()->status)->toBe(BookingStatus::Cancelled)
        ->and($store->fresh()->settings->reserved_parcel_count)->toBe(0)
        ->and($booking->events()->where('from_state', BookingStatus::PaymentRequired)->where('to_state', BookingStatus::Cancelled)->count())->toBe(1);
})->skip(fn (): bool => config('database.default') !== 'mysql', 'MySQL concurrency suite only.');

it('never receives a parcel before its concurrent final activation commits', function () {
    $store = Store::factory()->create();
    $booking = mysqlPendingBooking($store);
    app(AcceptBooking::class)->handle($store->owner, $booking, 'mysql-receipt-activation-accept');
    $parcel = $booking->parcels()->firstOrFail();
    $photo = UploadedFile::fake()->image('mysql-activation-receipt.png', 32, 32);

    $confirmation = mysqlWorker('cash-confirm', $store->owner->user, $booking->id, 'mysql-final-cash-confirm');
    $receipt = mysqlWorker('parcel-receive', $store->owner->user, $parcel->id, 'mysql-activation-receipt', $photo->getRealPath());
    $confirmation->start();
    $receipt->start();
    $confirmation->wait();
    $receipt->wait();

    $parcel->refresh();
    expect($confirmation->isSuccessful())->toBeTrue($confirmation->getErrorOutput())
        ->and($booking->fresh()->status)->toBe(BookingStatus::Active)
        ->and($parcel->status === ParcelStatus::Received || ! $receipt->isSuccessful())->toBeTrue()
        ->and($booking->events()->where('event_type', 'parcel.received')->count())->toBe($parcel->status === ParcelStatus::Received ? 1 : 0);
})->skip(fn (): bool => config('database.default') !== 'mysql', 'MySQL concurrency suite only.');

it('serializes simultaneous claims for separate parcels and completes once', function () {
    $store = Store::factory()->create();
    $booking = Booking::factory()->create(['store_id' => $store->id, 'status' => BookingStatus::Active, 'payment_status' => PaymentStatus::Confirmed]);
    $firstParcel = Parcel::factory()->create(['booking_id' => $booking->id, 'position' => 1, 'status' => ParcelStatus::Received, 'received_at' => now()]);
    $secondParcel = Parcel::factory()->create(['booking_id' => $booking->id, 'position' => 2, 'status' => ParcelStatus::Received, 'received_at' => now()]);
    $store->settings()->update(['reserved_parcel_count' => 0, 'current_parcel_count' => 2]);
    PaymentReference::create([
        'booking_id' => $booking->id, 'purpose' => PaymentPurpose::ServiceFee,
        'submitted_by_user_id' => $booking->shopper->user_id, 'verified_by_user_id' => $store->owner->user_id,
        'payment_method' => PaymentMethod::Cash, 'amount' => $booking->service_fee, 'currency' => 'PHP',
        'status' => PaymentStatus::Confirmed, 'submitted_at' => now(), 'verified_at' => now(),
    ]);
    $verificationFor = function (Parcel $parcel) use ($store): ClaimVerification {
        $credential = ClaimCredential::create([
            'parcel_id' => $parcel->id, 'token_hash' => hash('sha256', Str::random(64)),
            'generation' => 1, 'status' => ClaimCredentialStatus::Active,
            'generated_at' => now(), 'expires_at' => now()->addMinutes(10),
        ]);

        return ClaimVerification::create([
            'claim_credential_id' => $credential->id, 'parcel_id' => $parcel->id, 'store_id' => $store->id,
            'verified_by_store_owner_profile_id' => $store->owner->id, 'request_id' => Str::uuid(),
            'result' => ClaimVerificationResult::Valid, 'verified_at' => now(), 'expires_at' => now()->addMinutes(2),
        ]);
    };
    $firstVerification = $verificationFor($firstParcel);
    $secondVerification = $verificationFor($secondParcel);

    runMysqlWorkers(
        'claim-complete',
        $store->owner->user,
        $firstVerification->id,
        'mysql-claim-complete-first',
        secondSubjectId: $secondVerification->id,
        secondKey: 'mysql-claim-complete-second',
    );

    expect($booking->fresh()->status)->toBe(BookingStatus::Completed)
        ->and($booking->parcels()->where('status', ParcelStatus::Claimed->value)->count())->toBe(2)
        ->and($store->fresh()->settings->current_parcel_count)->toBe(0)
        ->and($booking->events()->where('event_type', 'parcel.claimed')->count())->toBe(2)
        ->and($booking->events()->where('event_type', 'booking.completed')->count())->toBe(1);
})->skip(fn (): bool => config('database.default') !== 'mysql', 'MySQL concurrency suite only.');

it('allows exactly one completion when distinct idempotency keys race for the same parcel claim', function (): void {
    $store = Store::factory()->create();
    $booking = Booking::factory()->create([
        'store_id' => $store->id,
        'status' => BookingStatus::Active,
        'payment_status' => PaymentStatus::Confirmed,
    ]);
    $parcel = Parcel::factory()->create([
        'booking_id' => $booking->id,
        'status' => ParcelStatus::Received,
        'received_at' => now(),
    ]);
    $store->settings()->update(['reserved_parcel_count' => 0, 'current_parcel_count' => 1]);
    PaymentReference::factory()->for($booking)->create([
        'purpose' => PaymentPurpose::ServiceFee,
        'submitted_by_user_id' => $booking->shopper->user_id,
        'verified_by_user_id' => $store->owner->user_id,
        'payment_method' => PaymentMethod::Cash,
        'amount' => $booking->service_fee,
        'status' => PaymentStatus::Confirmed,
        'verified_at' => now(),
    ]);
    $credential = ClaimCredential::factory()->for($parcel)->create();
    $verification = ClaimVerification::factory()
        ->for($credential, 'credential')
        ->for($parcel)
        ->for($store)
        ->for($store->owner, 'verifier')
        ->create();

    $barrier = storage_path('framework/testing/mysql-concurrency/'.Str::uuid());
    File::ensureDirectoryExists($barrier);
    $first = mysqlWorker('claim-complete', $store->owner->user, $verification->id, 'mysql-same-claim-first', $barrier);
    $second = mysqlWorker('claim-complete', $store->owner->user, $verification->id, 'mysql-same-claim-second', $barrier);

    try {
        $first->start();
        $second->start();
        $deadline = microtime(true) + MYSQL_CONCURRENCY_BARRIER_TIMEOUT_SECONDS;
        while (count(File::glob("{$barrier}/*.ready")) < 2 && microtime(true) < $deadline) {
            usleep(10_000);
        }
        expect(File::glob("{$barrier}/*.ready"))->toHaveCount(2);
        File::put("{$barrier}/release", 'release');
        $first->wait();
        $second->wait();
    } finally {
        foreach ([$first, $second] as $worker) {
            if ($worker->isRunning()) {
                $worker->stop();
            }
        }
        File::deleteDirectory($barrier);
    }

    $workers = collect([$first, $second]);
    $credential->refresh();
    $verification->refresh();
    expect($workers->filter(fn (Process $process): bool => $process->isSuccessful())->count())->toBe(1)
        ->and($credential->status)->toBe(ClaimCredentialStatus::Used)
        ->and($credential->used_at)->not->toBeNull()
        ->and(ClaimCredential::query()->where('parcel_id', $parcel->id)->where('status', ClaimCredentialStatus::Used)->count())->toBe(1)
        ->and($verification->result)->toBe(ClaimVerificationResult::Completed)
        ->and($parcel->fresh()->status)->toBe(ParcelStatus::Claimed)
        ->and($store->fresh()->settings->current_parcel_count)->toBe(0)
        ->and($booking->fresh()->status)->toBe(BookingStatus::Completed)
        ->and($booking->events()->where('event_type', 'parcel.claimed')->count())->toBe(1)
        ->and($booking->events()->where('event_type', 'booking.completed')->count())->toBe(1);
})->skip(fn (): bool => config('database.default') !== 'mysql', 'MySQL concurrency suite only.');

it('serializes concurrent credit-purchase confirmation', function () {
    $administrator = mysqlAdministrator();
    $purchase = StoreCreditPurchase::factory()->create(['status' => CreditPurchaseStatus::Pending]);

    runMysqlWorkers('credit-confirm', $administrator, $purchase->id, 'mysql-credit-confirm');

    expect($purchase->fresh()->status)->toBe(CreditPurchaseStatus::Confirmed)
        ->and(StoreCreditLedgerEntry::query()->where('source_key', "credit-purchase:{$purchase->id}")->count())->toBe(1);
})->skip(fn (): bool => config('database.default') !== 'mysql', 'MySQL concurrency suite only.');

it('refuses concurrent administrator deactivation requests because admin access is console-managed', function () {
    $firstAdministrator = mysqlAdministrator();
    $secondAdministrator = mysqlAdministrator();
    $worker = fn (User $actor, User $subject, string $key): Process => new Process([
        PHP_BINARY,
        base_path('tests/Support/mysql_concurrency_worker.php'),
        'account-deactivate',
        (string) $actor->id,
        (string) $subject->id,
        $key,
    ], base_path(), timeout: MYSQL_CONCURRENCY_WORKER_TIMEOUT_SECONDS);
    $first = $worker($firstAdministrator, $secondAdministrator, 'mysql-admin-deactivate-first');
    $second = $worker($secondAdministrator, $firstAdministrator, 'mysql-admin-deactivate-second');
    $first->start();
    $second->start();
    $first->wait();
    $second->wait();

    $workers = collect([$first, $second]);
    expect($workers->filter(fn (Process $process): bool => $process->isSuccessful())->count())->toBe(0)
        ->and($workers->every(fn (Process $process): bool => str_contains($process->getErrorOutput(), BusinessRuleException::class)))->toBeTrue()
        ->and(User::query()->whereKey([$firstAdministrator->id, $secondAdministrator->id])->where('role', UserRole::Administrator->value)->where('is_active', true)->count())->toBe(2);
})->skip(fn (): bool => config('database.default') !== 'mysql', 'MySQL concurrency suite only.');

it('serializes courier payment against refusal without duplicate settlement or reservation release', function () {
    $store = Store::factory()->create();
    $booking = Booking::factory()->create(['store_id' => $store->id, 'status' => BookingStatus::Active, 'payment_workflow_version' => 2]);
    $parcel = Parcel::factory()->create([
        'booking_id' => $booking->id, 'status' => ParcelStatus::Pending, 'is_cod' => true,
        'cod_amount' => '100.00', 'cod_funding_mode' => CodFundingMode::Cash,
        'cash_cod_amount' => '100.00', 'digital_cod_amount' => '0.00',
        'reservation_expires_at' => now()->addHour(),
    ]);
    $store->settings()->update(['reserved_parcel_count' => 1]);
    $payment = mysqlWorker('courier-payment', $store->owner->user, $parcel->id, 'mysql-courier-payment');
    $refusal = mysqlWorker('courier-refusal', $store->owner->user, $parcel->id, 'mysql-courier-refusal');
    $payment->start();
    $refusal->start();
    $payment->wait();
    $refusal->wait();

    expect(CourierSettlement::query()->where('parcel_id', $parcel->id)->count())->toBe(1)
        ->and($parcel->fresh()->status)->toBe(ParcelStatus::Expired)
        ->and($store->fresh()->settings->reserved_parcel_count)->toBe(0)
        ->and(CourierSettlement::query()->where('parcel_id', $parcel->id)->firstOrFail()->events()->count())->toBeIn([1, 2]);
})->skip(fn (): bool => config('database.default') !== 'mysql', 'MySQL concurrency suite only.');

it('replays duplicate courier recovery without duplicate refund or event', function () {
    $store = Store::factory()->create();
    $booking = Booking::factory()->create(['store_id' => $store->id, 'status' => BookingStatus::Expired, 'payment_workflow_version' => 2]);
    $parcel = Parcel::factory()->create(['booking_id' => $booking->id, 'status' => ParcelStatus::Expired, 'is_cod' => true, 'cod_amount' => '100.00']);
    $settlement = CourierSettlement::query()->create([
        'parcel_id' => $parcel->id, 'status' => CourierSettlementStatus::Reversed,
        'funding_source' => CourierSettlementFundingSource::PrefundedCash,
        'expected_cod_amount' => '100.00', 'actual_cod_amount' => '100.00', 'effective_cod_amount' => '100.00',
        'paid_at' => now()->subHour(), 'refused_at' => now()->subMinutes(30), 'reversed_at' => now()->subMinute(),
    ]);
    $principal = PaymentObligation::factory()->create([
        'booking_id' => $booking->id, 'parcel_id' => $parcel->id,
        'obligation_type' => PaymentObligationType::CodPrincipal, 'direction' => PaymentDirection::Inbound,
        'due_stage' => PaymentDueStage::Activation, 'payment_method' => PaymentMethod::Cash, 'amount' => '100.00',
    ]);
    $reference = PaymentReference::factory()->create(['booking_id' => $booking->id, 'status' => PaymentStatus::Confirmed, 'amount' => '100.00']);
    PaymentAllocation::factory()->create(['payment_reference_id' => $reference->id, 'payment_obligation_id' => $principal->id, 'amount' => '100.00']);

    runMysqlWorkers('courier-recovery', $store->owner->user, $parcel->id, 'mysql-courier-recovery');

    expect($settlement->fresh()->status)->toBe(CourierSettlementStatus::Recovered)
        ->and($settlement->events()->where('event_type', 'recovery_confirmed')->count())->toBe(1)
        ->and(PaymentObligation::query()->where('courier_settlement_id', $settlement->id)->where('direction', PaymentDirection::Outbound)->count())->toBe(1);
})->skip(fn (): bool => config('database.default') !== 'mysql', 'MySQL concurrency suite only.');

it('a policy save racing a store settings save never leaves a setting outside the policy in force', function () {
    $store = Store::factory()->create();
    $store->settings()->update(['small_parcel_fee' => '32.00', 'medium_parcel_fee' => '42.00']);
    $versionBefore = PricingPolicy::current()->version;
    $save = mysqlWorker('pricing-policy-save', mysqlAdministrator(), 0, 'mysql-policy-race');
    $update = mysqlWorker('store-settings-update', $store->owner->user, $store->id, 'unused');
    $save->start();
    $update->start();
    $save->wait();
    $update->wait();

    // The settings save either ran first (and was then clamped by the policy save) or re-validated
    // against the newer version it locked and was refused.
    expect($save->isSuccessful())->toBeTrue($save->getErrorOutput())
        ->and($update->isSuccessful() || str_contains($update->getErrorOutput(), 'PRICING_POLICY_CHANGED'))->toBeTrue($update->getErrorOutput());
    $policy = PricingPolicy::current();
    $settings = $store->settings()->first();
    expect($policy->version)->toBe($versionBefore + 1)
        ->and((float) $settings->small_parcel_fee)->toBeGreaterThanOrEqual((float) $policy->small_fee_min)
        ->and((float) $settings->medium_parcel_fee)->toBeGreaterThanOrEqual((float) $policy->medium_fee_min);
})->skip(fn (): bool => config('database.default') !== 'mysql', 'MySQL concurrency suite only.');
