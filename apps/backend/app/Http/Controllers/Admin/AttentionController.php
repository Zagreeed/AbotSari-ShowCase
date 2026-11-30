<?php

namespace App\Http\Controllers\Admin;

use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\CreditPurchaseStatus;
use App\Enums\DeliveryStatus;
use App\Enums\StoreApplicationStatus;
use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\DeferredCodRecord;
use App\Models\NotificationDelivery;
use App\Models\Store;
use App\Models\StoreCreditPurchase;
use App\Models\StoreDocument;
use App\Services\Admin\AdminAlerts;
use App\Support\Money;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

/**
 * What needs a hand right now, for the console's Overview and nav counts. Every figure is a live
 * count, not a range: "now" checks, plus the server's own health for the last 24 hours.
 */
class AttentionController extends Controller
{
    #[Response(type: 'array{data: array{checked_at: string, alerts: array{errors: int, warnings: int}, applications_waiting: array{count: int, oldest_submitted_at: string|null}, deferred_cod_overdue: array{count: int, amount: string}, failed_checkouts: array{count: int}, low_credit_stores: array{count: int}, near_full_stores: array{count: int}, unanswered_on_demand: array{count: int}, expiring_documents: array{count: int}, system: array{scheduler: array{last_seen_at: string|null, stale: bool}, queue: array{last_seen_at: string|null, stale: bool}, failed_jobs_24h: int, push: array{sent: int, failed: int, delivery_rate: float|null}}}}')]
    public function __invoke(AdminAlerts $alerts): JsonResponse
    {
        $all = $alerts->all();
        $waiting = Store::query()->where('application_status', StoreApplicationStatus::PendingReview->value);
        $oldest = (clone $waiting)->min('submitted_at');
        $overdue = DeferredCodRecord::query()->overdue();
        $owed = Money::toCents((string) ((clone $overdue)->selectRaw(DeferredCodRecord::OWED_SUM_SQL.' as owed')->value('owed') ?? '0'));
        $since = now()->subDay();
        $push = NotificationDelivery::query()->where('channel', 'push')->where('updated_at', '>=', $since)
            ->whereIn('status', [DeliveryStatus::Sent->value, DeliveryStatus::Failed->value])
            ->groupBy('status')->selectRaw('status, COUNT(*) as aggregate')->pluck('aggregate', 'status');
        $sent = (int) ($push[DeliveryStatus::Sent->value] ?? 0);
        $failed = (int) ($push[DeliveryStatus::Failed->value] ?? 0);

        return response()->json(['data' => [
            'checked_at' => now()->toIso8601String(),
            'alerts' => [
                'errors' => $all->where('severity', 'error')->count(),
                'warnings' => $all->where('severity', 'warning')->count(),
            ],
            'applications_waiting' => [
                'count' => (clone $waiting)->count(),
                'oldest_submitted_at' => $oldest === null ? null : now()->parse($oldest, 'UTC')->toIso8601String(),
            ],
            'deferred_cod_overdue' => ['count' => (clone $overdue)->count(), 'amount' => Money::formatCents($owed)],
            'failed_checkouts' => ['count' => StoreCreditPurchase::query()->where('status', CreditPurchaseStatus::Failed->value)->where('failed_at', '>=', $since)->count()],
            'low_credit_stores' => ['count' => Store::query()->lowCredit()->count()],
            'near_full_stores' => ['count' => Store::query()->nearFull()->count()],
            'unanswered_on_demand' => ['count' => Booking::query()->where('booking_type', BookingType::OnDemand->value)->where('status', BookingStatus::Pending->value)->count()],
            'expiring_documents' => ['count' => StoreDocument::query()->whereNotNull('expires_on')
                ->where('expires_on', '<=', now('Asia/Manila')->addDays(30)->toDateString())
                ->whereHas('store', fn ($store) => $store->where('application_status', StoreApplicationStatus::Approved->value))->count()],
            'system' => [
                'scheduler' => $alerts->heartbeat('scheduler'),
                'queue' => $alerts->heartbeat('queue'),
                'failed_jobs_24h' => DB::table('failed_jobs')->where('failed_at', '>=', $since)->count(),
                'push' => ['sent' => $sent, 'failed' => $failed, 'delivery_rate' => $sent + $failed === 0 ? null : round($sent / ($sent + $failed), 3)],
            ],
        ]]);
    }
}
