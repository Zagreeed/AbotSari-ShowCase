<?php

namespace App\Console\Commands;

use App\Contracts\PrivateFileStore;
use App\Models\Booking;
use App\Models\Notification;
use App\Models\Parcel;
use App\Models\PaymentReference;
use App\Models\Rating;
use App\Models\Store;
use App\Models\StoreCreditPurchase;
use App\Models\StoreDocument;
use App\Models\User;
use App\Support\Demo\DemoData;
use Illuminate\Console\Command;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * Deletes everything demo:seed made, found from the demo accounts (email @DemoData::DOMAIN) outward.
 * Real accounts, stores, credit plans and the pricing policy are never touched. Without --force it
 * only prints what it would delete.
 */
class DemoRemoveCommand extends Command
{
    protected $signature = 'demo:remove {--force : Delete (without it, only count)}';

    protected $description = 'Remove all demo:seed data, keeping real accounts and stores';

    public function handle(PrivateFileStore $files): int
    {
        $users = $this->ids(DB::table('users')->where('email', 'like', '%@'.DemoData::DOMAIN));
        if ($users === []) {
            $this->info('No demo data found.');

            return self::SUCCESS;
        }
        $shoppers = $this->ids(DB::table('shopper_profiles')->whereIn('user_id', $users));
        $owners = $this->ids(DB::table('store_owner_profiles')->whereIn('user_id', $users));
        $stores = $this->ids(DB::table('stores')->whereIn('store_owner_profile_id', $owners));
        $bookings = $this->ids(DB::table('bookings')->where(fn ($q) => $q->whereIn('store_id', $stores)->orWhereIn('shopper_profile_id', $shoppers)));

        // Demo shoppers only ever book at demo stores. A crossing booking means something else is mixed in: stop.
        $crossing = DB::table('bookings')->whereIn('id', $bookings)->where(fn ($q) => $q->whereNotIn('store_id', $stores)->orWhereNotIn('shopper_profile_id', $shoppers))->count();
        if ($crossing > 0) {
            $this->error("{$crossing} bookings link demo and real accounts. Nothing was deleted.");

            return self::FAILURE;
        }

        $parcels = $this->ids(DB::table('parcels')->whereIn('booking_id', $bookings));
        $purchases = $this->ids(DB::table('store_credit_purchases')->whereIn('store_id', $stores));
        $deferred = $this->ids(DB::table('deferred_cod_records')->whereIn('parcel_id', $parcels));
        $references = $this->ids(DB::table('payment_references')->where(fn ($q) => $q->whereIn('booking_id', $bookings)
            ->orWhereIn('store_credit_purchase_id', $purchases)->orWhereIn('deferred_cod_record_id', $deferred)));
        $obligations = $this->ids(DB::table('payment_obligations')->whereIn('booking_id', $bookings));
        $adjustments = $this->ids(DB::table('payment_adjustments')->whereIn('booking_id', $bookings));
        $disputes = $this->ids(DB::table('payment_disputes')->whereIn('booking_id', $bookings));
        $settlements = $this->ids(DB::table('courier_settlements')->whereIn('parcel_id', $parcels));
        $credentials = $this->ids(DB::table('claim_credentials')->whereIn('parcel_id', $parcels));
        $notifications = $this->ids(DB::table('notifications')->where(fn ($q) => $q->whereIn('recipient_user_id', $users)->orWhereIn('booking_id', $bookings)));
        $tokens = $this->ids(DB::table('personal_access_tokens')->where('tokenable_type', User::class)->whereIn('tokenable_id', $users));
        $documents = DB::table('store_documents')->whereIn('store_id', $stores);
        $fileIds = array_values(array_unique(array_merge(
            $this->ids(DB::table('private_files')->whereIn('uploaded_by_user_id', $users)),
            (clone $documents)->pluck('private_file_id')->all(),
            DB::table('parcels')->whereIn('id', $parcels)->whereNotNull('receipt_photo_file_id')->pluck('receipt_photo_file_id')->all(),
            DB::table('payment_references')->whereIn('id', $references)->whereNotNull('proof_file_id')->pluck('proof_file_id')->all(),
        )));
        $subjects = [User::class => $users, Store::class => $stores, Booking::class => $bookings, Parcel::class => $parcels,
            StoreCreditPurchase::class => $purchases, PaymentReference::class => $references, Notification::class => $notifications,
            StoreDocument::class => $this->ids(clone $documents), Rating::class => $this->ids(DB::table('ratings')->whereIn('booking_id', $bookings))];

        // Children before parents, so every foreign key holds at each step: [table, column, ids, extra where].
        $notificationType = fn ($q) => $q->where('aggregate_type', Notification::class);
        $steps = [
            ['notification_deliveries', 'notification_id', $notifications],
            ['outbox_events', 'aggregate_id', $notifications, $notificationType],
            ['notifications', 'id', $notifications],
            ['payment_allocations', 'payment_reference_id', $references],
            ['payment_allocations', 'payment_obligation_id', $obligations],
            ['payment_allocation_intents', 'payment_reference_id', $references],
            ['payment_allocation_intents', 'payment_obligation_id', $obligations],
            ['confirmed_payment_reference_claims', 'payment_reference_id', $references],
            ['payment_dispute_evidence', 'payment_dispute_id', $disputes],
            ['payment_disputes', 'id', $disputes],
            ['payment_obligations', 'id', $obligations],
            ['courier_settlement_events', 'courier_settlement_id', $settlements],
            ['courier_settlements', 'id', $settlements],
            ['payment_adjustment_evidence', 'payment_adjustment_id', $adjustments],
            ['payment_adjustments', 'id', $adjustments],
            ['claim_verifications', 'parcel_id', $parcels],
            ['claim_credentials', 'id', $credentials],
            ['store_credit_ledger_entries', 'store_id', $stores],
            ['payment_references', 'id', $references],
            ['deferred_cod_records', 'id', $deferred],
            ['payment_receiver_snapshots', 'booking_id', $bookings],
            ['booking_credentials', 'booking_id', $bookings],
            ['booking_events', 'booking_id', $bookings],
            ['parcel_issues', 'parcel_id', $parcels],
            ['ratings', 'booking_id', $bookings],
            ['parcels', 'id', $parcels],
            ['bookings', 'id', $bookings],
            ['store_credit_purchases', 'id', $purchases],
            ['store_documents', 'store_id', $stores],
            ['store_status_histories', 'store_id', $stores],
            ['store_operating_hours', 'store_id', $stores],
            ['store_settings', 'store_id', $stores],
            ['store_payment_methods', 'store_id', $stores],
            ['stores', 'id', $stores],
            ['private_files', 'id', $fileIds],
            ['audit_logs', 'actor_user_id', $users],
            ...array_map(fn (string $type, array $ids): array => ['audit_logs', 'subject_id', $ids, fn ($q) => $q->where('subject_type', $type)], array_keys($subjects), $subjects),
            ['account_status_histories', 'user_id', $users],
            ['idempotency_keys', 'user_id', $users],
            ['devices', 'user_id', $users],
            ['personal_access_tokens', 'id', $tokens],
            ['email_verification_codes', 'user_id', $users],
            ['sessions', 'user_id', $users],
            ['shopper_profiles', 'id', $shoppers],
            ['store_owner_profiles', 'id', $owners],
            ['users', 'id', $users],
        ];

        $stored = DB::table('private_files')->whereIn('id', $fileIds)->get(['disk', 'path', 'metadata']);
        $counts = [];
        // The dry run makes the same deletes and rolls them back, so its counts are exact.
        DB::beginTransaction();
        try {
            // A booking and its payment-review reference point at each other; break that loop first.
            DB::table('bookings')->whereIn('id', $bookings)->update(['payment_review_reference_id' => null]);
            foreach (array_chunk($stores, 500) as $chunk) {
                DB::table('store_documents')->whereIn('store_id', $chunk)->update(['replaces_document_id' => null]);
            }
            foreach ($steps as $step) {
                [$table, $column, $ids] = $step;
                $extra = $step[3] ?? null;
                // MySQL allows at most 65,535 placeholders a statement, so long id lists go in chunks.
                foreach (array_chunk($ids, 1000) as $chunk) {
                    $counts[$table] = ($counts[$table] ?? 0) + DB::table($table)->whereIn($column, $chunk)->when($extra, $extra)->delete();
                }
            }
            DB::table('password_reset_tokens')->where('email', 'like', '%@'.DemoData::DOMAIN)->delete();
            $this->option('force') ? DB::commit() : DB::rollBack();
        } catch (Throwable $e) {
            DB::rollBack();
            throw $e;
        }
        $this->table(['Table', 'Demo rows'], collect($counts)->filter()->map(fn ($n, $table) => [$table, $n])->values()->all());
        if (! $this->option('force')) {
            $this->info('Dry run: nothing was deleted. Re-run with --force to delete these rows.');

            return self::SUCCESS;
        }

        // The rows are gone; the stored files are best effort, and a leftover one is harmless.
        $failed = 0;
        foreach ($stored as $file) {
            try {
                $files->delete($file->disk, $file->path, json_decode((string) $file->metadata, true) ?: []);
            } catch (Throwable) {
                $failed++;
            }
        }
        $this->info('Removed '.array_sum($counts).' demo rows.'.($failed ? " {$failed} stored files could not be deleted." : ''));

        return self::SUCCESS;
    }

    /** @return list<int> */
    private function ids(Builder $query): array
    {
        return $query->pluck('id')->map(fn ($id): int => (int) $id)->all();
    }
}
