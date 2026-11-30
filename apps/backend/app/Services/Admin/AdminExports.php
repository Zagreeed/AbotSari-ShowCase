<?php

namespace App\Services\Admin;

use App\Http\Requests\Admin\StoreAnalyticsExportRequest;
use App\Models\Booking;
use App\Models\PaymentReference;
use App\Models\Rating;
use App\Models\Store;
use App\Models\StoreCreditLedgerEntry;
use App\Models\StoreCreditPurchase;
use App\Models\User;
use App\Services\Booking\BookingEarnings;
use App\Support\Money;
use Illuminate\Database\Eloquent\Builder;

/** The admin lists and one store's analytics as Excel workbooks (see Sheet for the P9 string rule). */
final class AdminExports
{
    public const BOOKING_TYPES = ['walk_in' => 'Walk-In', 'pre_scheduled' => 'Pre-Scheduled', 'on_demand' => 'On-Demand'];

    public const LEDGER = [
        'purchase_credit' => 'Bought credits', 'parcel_debit' => 'Parcel received', 'adjustment_credit' => 'Added by head office',
        'adjustment_debit' => 'Removed by head office', 'reversal' => 'Reversed', 'welcome_credit' => 'Welcome credits',
    ];

    /** @param  Builder<Store>  $stores  loaded through Store::forAdmin() */
    public function stores(Builder $stores, string $path): void
    {
        $sheet = (new Sheet($path))->begin('Stores', 'AbotSari stores', [
            'Store ID' => 9, 'Store' => 30, 'Listed for shoppers' => 12, 'Owner' => 24, 'Owner email' => 30, 'Owner mobile' => 16,
            'Street address' => 30, 'Barangay' => 20, 'City' => 18, 'Parcel space' => 10, 'Held' => 8, 'Reserved' => 10,
            'Credits balance' => 12, 'Credits free' => 12, 'Bookings' => 10, 'Ratings' => 9, 'Average rating' => 10, 'On AbotSari since' => 22,
        ]);
        foreach ($stores->lazy(200) as $store) {
            /** @var Store $store */
            $owner = $store->owner?->user;
            $reserved = (int) ($store->settings?->reserved_parcel_count ?? 0);
            $balance = (int) ($store->credit_balance ?? 0);
            $sheet->row([
                (int) $store->id, $store->name, $store->listing_status->value === 'active' && $store->application_status->value === 'approved' ? 'Yes' : 'No',
                $owner?->name, $owner?->email, $owner?->mobile_number, $store->address, $store->barangay, $store->city,
                $store->settings?->max_parcel_capacity, $store->settings?->current_parcel_count, $store->settings?->reserved_parcel_count,
                $balance, max($balance - $reserved, 0), (int) $store->bookings_count, (int) $store->ratings_count,
                $store->ratings_avg === null ? null : round((float) $store->ratings_avg, 1), $store->reviewed_at,
            ]);
        }
        $sheet->close();
    }

    /** @param  Builder<User>  $accounts  from AccountOversightService::filtered() */
    public function accounts(Builder $accounts, string $title, string $path): void
    {
        $sheet = (new Sheet($path))->begin('Accounts', $title, [
            'Account ID' => 11, 'Name' => 26, 'Email' => 32, 'Email verified' => 10, 'Mobile' => 16, 'Role' => 14,
            'Status' => 13, 'Bookings' => 10, 'Deferred COD overdue (PHP)' => 16, 'Overdue since' => 22, 'Joined' => 22,
        ]);
        foreach ($accounts->lazy(200) as $account) {
            /** @var User $account */
            $sheet->row([
                (int) $account->id, $account->name, $account->email, $account->email_verified_at ? 'Yes' : 'No', $account->mobile_number,
                ucfirst(str_replace('_', ' ', $account->role->value)), $account->is_active ? 'Active' : 'Deactivated', (int) $account->bookings_count,
                $account->cod_overdue_amount === null ? null : Money::toCents((string) $account->cod_overdue_amount) / 100,
                $account->cod_overdue_since === null ? null : now()->parse($account->cod_overdue_since, 'UTC'), $account->created_at,
            ]);
        }
        $sheet->close();
    }

    public function analytics(Store $store, StoreAnalyticsExportRequest $request, string $path): void
    {
        [$from, $to] = $request->range();
        $period = now()->parse($request->validated('from'))->format('j M Y').' to '.now()->parse($request->validated('to'))->format('j M Y');
        $owner = $store->owner?->user;
        $notes = $request->includes('owner') && $owner
            ? ['Owner: '.$owner->name.', '.$owner->email.($owner->mobile_number ? ', '.$owner->mobile_number : '')]
            : [];
        $sheet = new Sheet($path);

        if ($request->includes('bookings')) {
            $sheet->begin('Bookings', "{$store->name}: bookings, {$period}", [
                'Booking' => 12, 'Made' => 22, 'Type' => 16, 'Status' => 18, 'Parcels' => 9, 'Service fee (PHP)' => 14, 'Completed' => 22,
            ], $notes);
            $notes = [];
            $bookings = Booking::query()->where('store_id', $store->id)->whereBetween('created_at', [$from, $to])->withCount('parcels')->oldest('created_at')->oldest('id');
            foreach ($bookings->lazy(200) as $booking) {
                /** @var Booking $booking */
                $sheet->row([
                    'Booking #'.$booking->id, $booking->created_at, self::BOOKING_TYPES[$booking->booking_type->value] ?? $booking->booking_type->value,
                    ucfirst(str_replace('_', ' ', $booking->status->value)), (int) $booking->parcels_count,
                    $booking->service_fee === null ? null : Money::toCents((string) $booking->service_fee) / 100, $booking->completed_at,
                ]);
            }
        }
        if ($request->includes('fees')) {
            // The store's own income, paid and completed bookings by completion day; never added to credit sales.
            $sheet->begin('Service fees', "{$store->name}: service fees earned, {$period}", ['Day' => 14, 'Fees earned (PHP)' => 16], $notes);
            $notes = [];
            $fees = BookingEarnings::summaryOf(BookingEarnings::paidBookings()->where('store_id', $store->id)->whereBetween('completed_at', [$from, $to]));
            ksort($fees['days']);
            foreach ($fees['days'] as $day => $amount) {
                $sheet->row([(string) $day, Money::toCents($amount) / 100]);
            }
        }
        if ($request->includes('credits')) {
            $sheet->begin('Credits', "{$store->name}: parcel credits, {$period}", ['When' => 22, 'What' => 24, 'Credits' => 9, 'Details' => 50], $notes);
            $notes = [];
            $entries = StoreCreditLedgerEntry::query()->where('store_id', $store->id)->whereBetween('occurred_at', [$from, $to])
                ->with(['purchase:id,plan_name', 'actor:id,first_name,last_name'])->oldest('occurred_at')->oldest('id');
            foreach ($entries->lazy(200) as $entry) {
                /** @var StoreCreditLedgerEntry $entry */
                $details = match (true) {
                    $entry->purchase !== null => 'Plan: '.$entry->purchase->plan_name,
                    $entry->booking_id !== null => 'Booking #'.$entry->booking_id,
                    is_string($entry->metadata['reason'] ?? null) => ($entry->actor?->name ? $entry->actor->name.': ' : '').$entry->metadata['reason'],
                    default => null,
                };
                $sheet->row([$entry->occurred_at, self::LEDGER[$entry->entry_type->value] ?? $entry->entry_type->value, (int) $entry->delta, $details]);
            }
        }
        if ($request->includes('ratings')) {
            $sheet->begin('Ratings', "{$store->name}: ratings, {$period}", ['When' => 22, 'Stars' => 8, 'Comment' => 60, 'Shown to shoppers' => 12], $notes);
            foreach (Rating::query()->where('store_id', $store->id)->whereBetween('created_at', [$from, $to])->oldest('created_at')->oldest('id')->lazy(200) as $rating) {
                /** @var Rating $rating */
                $sheet->row([$rating->created_at, (int) $rating->score, $rating->comment, $rating->is_visible ? 'Yes' : 'No']);
            }
        }
        $sheet->close();
    }

    /**
     * The Analytics view's tables under its filter bar, one sheet each. Every money sheet is one kind of
     * money and carries a note saying so: credit sales, store fees, COD and Deferred COD never share a total.
     */
    public function network(NetworkAnalytics $analytics, AnalyticsScope $scope, string $path): void
    {
        $areas = $analytics->areas($scope);
        $bookings = $analytics->bookings($scope);
        $money = $analytics->money($scope);
        $space = $analytics->space($scope);
        $ratings = $analytics->ratings($scope);
        $range = $areas['range'];
        $period = now()->parse($range['from'])->format('j M Y').' to '.now()->parse($range['to'])->format('j M Y');
        $where = $areas['scope']['name'];
        $filters = array_filter([
            $scope->storeStatuses === [] ? null : 'Stores: '.implode(', ', array_map(fn (string $status): string => str_replace('_', ' ', $status), $scope->storeStatuses)),
            $scope->types === [] ? null : 'Booking types: '.implode(', ', array_map(fn (string $type): string => self::BOOKING_TYPES[$type] ?? $type, $scope->types)),
            $scope->activeShoppers ? 'Active Online Shoppers only' : null,
        ]);
        $notes = $filters === [] ? [] : [implode('. ', $filters).'.'];
        $apart = 'One kind of money. Never added to the other money sheets.';
        $peso = fn (string $amount): float => Money::toCents($amount) / 100;
        $sheet = new Sheet($path);

        if ($areas['child_level'] === 'store') {
            $sheet->begin('Stores', "{$where}: stores, {$period}", ['Store' => 30, 'Listed' => 9, 'Low on credits' => 12, 'Near full' => 10, 'Bookings' => 10, 'Credits free' => 12], $notes);
            foreach ($areas['stores'] as $store) {
                $sheet->row([$store['name'], $store['listed'] ? 'Yes' : 'No', $store['low_credit'] ? 'Yes' : 'No', $store['near_full'] ? 'Yes' : 'No', $store['bookings'], $store['credits_available']]);
            }
        } else {
            $sheet->begin('Areas', "{$where}, by {$areas['child_level']}: {$period}", [
                'Place' => 30, 'PSGC code' => 14, 'Stores' => 9, 'Listed' => 9, 'Matching the store filter' => 14,
                'Online Shoppers who booked' => 16, 'Before' => 10, 'Bookings' => 10, 'Bookings before' => 12,
            ], $notes);
            foreach ($areas['children'] as $child) {
                $booked = (array) (((array) $bookings['by_area'])[$child['code']] ?? ['bookings' => 0, 'previous' => 0]);
                $sheet->row([$child['name'], $child['code'], $child['stores'], $child['listed_stores'], $child['matching_stores'], $child['booked_shoppers'], $child['previous_booked_shoppers'], $booked['bookings'], $booked['previous']]);
            }
        }

        $sheet->begin('Bookings per day', "{$where}: bookings per day by type, {$period}", ['Day' => 14, 'Walk-In' => 10, 'Pre-Scheduled' => 13, 'On-Demand' => 11, 'All' => 9]);
        foreach ((array) $bookings['by_day_by_type'] as $day => $types) {
            $sheet->row([(string) $day, $types['walk_in'], $types['pre_scheduled'], $types['on_demand'], array_sum($types)]);
        }
        $funnel = $bookings['funnel'];
        $sheet->begin('Funnel', "{$where}: where the bookings made in the period stand now", ['Stage' => 36, 'Bookings' => 10]);
        foreach ([
            'Requested' => $funnel['requested'], 'Answered by the store' => $funnel['answered'], 'Not answered: expired' => $funnel['not_answered']['expired'],
            'Not answered: still waiting' => $funnel['not_answered']['waiting'], 'Not answered: withdrawn' => $funnel['not_answered']['other'],
            'Accepted' => $funnel['accepted'], 'Declined by the store' => $funnel['declined'], 'Paid' => $funnel['paid'],
            'Unpaid: waiting payment' => $funnel['unpaid']['waiting_payment'], 'Unpaid: cancelled or lapsed' => $funnel['unpaid']['cancelled'],
            'Picked up' => $funnel['picked_up'], 'Still active' => $funnel['after_paid']['active'], 'Paid, not picked up' => $funnel['after_paid']['not_picked_up'],
        ] as $stage => $count) {
            $sheet->row([$stage, $count]);
        }
        $sheet->begin('Weekdays', "{$where}: bookings by weekday, {$period}", ['Weekday' => 12, 'Walk-In' => 10, 'Pre-Scheduled' => 13, 'On-Demand' => 11, 'All' => 9]);
        foreach ($bookings['by_weekday_by_type'] as $day) {
            $sheet->row([now()->startOfWeek()->addDays($day['weekday'] - 1)->format('l'), $day['walk_in'], $day['pre_scheduled'], $day['on_demand'], $day['walk_in'] + $day['pre_scheduled'] + $day['on_demand']]);
        }

        $plans = array_column($money['credit_sales']['by_plan'], 'name', 'code');
        $planColumns = [];
        foreach ($plans as $code => $name) {
            // One column per plan code; a name two codes share carries its code.
            $planColumns[isset($planColumns["{$name} (PHP)"]) ? "{$name}, {$code} (PHP)" : "{$name} (PHP)"] = 14;
        }
        $sheet->begin('Credit sales', "{$where}: credit sales per day by plan, {$period}", ['Day' => 14, ...$planColumns], ["AbotSari's revenue. {$apart}"]);
        foreach ((array) $money['credit_sales']['by_day_by_plan'] as $day => $byPlan) {
            $sheet->row([(string) $day, ...array_map(fn (string|int $code): float => $peso($byPlan[$code] ?? '0.00'), array_keys($plans))]);
        }
        $sheet->begin('Plans', "{$where}: which plans sell, {$period}", ['Plan' => 20, 'Purchases' => 11, 'Credit sales (PHP)' => 16], ["AbotSari's revenue. {$apart}"]);
        foreach ($money['credit_sales']['by_plan'] as $plan) {
            $sheet->row([$plan['name'], $plan['purchases'], $peso($plan['total'])]);
        }
        $sheet->begin('Store fees', "{$where}: store fees earned per day, {$period}", ['Day' => 14, 'Fees earned (PHP)' => 16], ["The stores' own income. {$apart}"]);
        foreach ((array) $money['store_fees']['by_day'] as $day => $amount) {
            $sheet->row([(string) $day, $peso($amount)]);
        }
        $sheet->begin('COD paid to couriers', "{$where}: COD paid to couriers per day, {$period}", ['Day' => 14, 'COD paid (PHP)' => 16], ["Passing through for sellers, income for no one here. Legacy COD from before courier records is not included. {$apart}"]);
        foreach ((array) $money['cod_handled']['by_day'] as $day => $amount) {
            $sheet->row([(string) $day, $peso($amount)]);
        }
        $owed = $money['deferred_cod'];
        $sheet->begin('Deferred COD now', "{$where}: Deferred COD still owed to stores, as of now", ['Owed' => 24, 'Amount (PHP)' => 14], [$apart]);
        $sheet->row(['Not yet due', $peso($owed['not_yet_due'])]);
        $sheet->row(['Past due', $peso($owed['overdue'])]);
        $sheet->row(['Defaulted', $peso($owed['defaulted'])]);

        $sheet->begin('Space by store', "{$where}: parcel space at listed stores, as of now", ['Store' => 30, 'Barangay' => 20, 'City' => 18, 'Parcel space' => 11, 'Held' => 8, 'Reserved' => 10, 'In use' => 9]);
        foreach ($space['stores'] as $store) {
            $sheet->row([$store['name'], $store['barangay'], $store['city'], $store['maximum'], $store['held'], $store['reserved'], $store['maximum'] > 0 ? (int) floor(($store['held'] + $store['reserved']) * 100 / $store['maximum']).'%' : null]);
        }
        $sheet->begin('Ratings by score', "{$where}: ratings by score, {$period}", ['Stars' => 8, 'Ratings' => 10]);
        foreach (array_reverse($ratings['by_score'], true) as $score => $count) {
            $sheet->row([(int) $score, $count]);
        }
        $sheet->close();
    }

    public const PURPOSES = [
        'service_fee' => 'Service fee', 'booking_payment' => 'Booking payment', 'cod_prefunding' => 'COD prefunding',
        'deferred_cod_reimbursement' => 'Deferred COD repayment', 'refund' => 'Refund', 'adjustment' => 'Adjustment', 'credit_purchase' => 'Credit purchase',
    ];

    /** @param  Builder<Booking>  $bookings  from OversightController's filtered bookings */
    public function bookings(Builder $bookings, string $path): void
    {
        $sheet = (new Sheet($path))->begin('Bookings', 'AbotSari bookings', [
            'Booking' => 12, 'Made' => 22, 'Type' => 16, 'Status' => 18, 'Store' => 30, 'Parcels' => 9, 'COD parcels' => 11,
            'Service fee (PHP)' => 14, 'Paid by' => 10, 'Payment' => 14, 'Completed' => 22,
        ]);
        foreach ($bookings->lazy(200) as $booking) {
            /** @var Booking $booking */
            $sheet->row([
                'Booking #'.$booking->id, $booking->created_at, self::BOOKING_TYPES[$booking->booking_type->value] ?? $booking->booking_type->value,
                ucfirst(str_replace('_', ' ', $booking->status->value)), $booking->store?->name, (int) $booking->parcels_count, (int) $booking->cod_parcels_count,
                $booking->service_fee === null ? null : Money::toCents((string) $booking->service_fee) / 100, $booking->payment_method?->value,
                ucfirst(str_replace('_', ' ', (string) $booking->payment_status?->value)), $booking->completed_at,
            ]);
        }
        $sheet->close();
    }

    /** @param  Builder<PaymentReference>  $payments  from OversightController's filtered transactions */
    public function transactions(Builder $payments, string $path): void
    {
        $sheet = (new Sheet($path))->begin('Transactions', 'AbotSari transactions', [
            'Payment' => 10, 'Purpose' => 22, 'For' => 22, 'Store' => 30, 'Amount (PHP)' => 13, 'Method' => 10, 'Status' => 12, 'Submitted' => 22, 'Verified' => 22,
        ], ['Each row is one purpose. Amounts of different purposes are never added together.']);
        foreach ($payments->lazy(200) as $payment) {
            /** @var PaymentReference $payment */
            $sheet->row([
                (int) $payment->id, self::PURPOSES[$payment->purpose->value] ?? $payment->purpose->value,
                $payment->store_credit_purchase_id ? 'Purchase #'.$payment->store_credit_purchase_id : ($payment->booking_id ? 'Booking #'.$payment->booking_id : null),
                $payment->booking?->store?->name ?? $payment->creditPurchase?->store?->name ?? $payment->deferredCodRecord?->parcel?->booking?->store?->name,
                Money::toCents((string) $payment->amount) / 100, $payment->payment_method->value, ucfirst(str_replace('_', ' ', $payment->status->value)),
                $payment->submitted_at, $payment->verified_at,
            ]);
        }
        $sheet->close();
    }

    /** @param  Builder<Rating>  $ratings  from OversightController's filtered ratings */
    public function ratings(Builder $ratings, string $path): void
    {
        $sheet = (new Sheet($path))->begin('Ratings', 'AbotSari ratings', ['When' => 22, 'Stars' => 8, 'Comment' => 60, 'Store' => 30, 'Booking' => 12, 'Shown to shoppers' => 12]);
        foreach ($ratings->lazy(200) as $rating) {
            /** @var Rating $rating */
            $sheet->row([$rating->created_at, (int) $rating->score, $rating->comment, $rating->store?->name, 'Booking #'.$rating->booking_id, $rating->is_visible ? 'Yes' : 'No']);
        }
        $sheet->close();
    }

    /** @param  Builder<StoreCreditPurchase>  $purchases  from CreditPurchaseReviewController's filtered list */
    public function creditPurchases(Builder $purchases, string $path): void
    {
        $sheet = (new Sheet($path))->begin('Credit checkouts', 'AbotSari credit checkouts', [
            'Purchase' => 12, 'Store' => 30, 'Plan' => 16, 'Credits' => 9, 'Amount (PHP)' => 13, 'Status' => 12, 'Started' => 22, 'Confirmed' => 22, 'Failed or rejected' => 22,
        ], ["Credit sales are AbotSari's revenue. A failed checkout charged nothing."]);
        foreach ($purchases->lazy(200) as $purchase) {
            /** @var StoreCreditPurchase $purchase */
            $sheet->row([
                'Purchase #'.$purchase->id, $purchase->store?->name, $purchase->plan_name, (int) $purchase->parcel_credits,
                Money::toCents((string) $purchase->amount) / 100, ucfirst($purchase->status->value), $purchase->created_at, $purchase->confirmed_at, $purchase->failed_at,
            ]);
        }
        $sheet->close();
    }
}
