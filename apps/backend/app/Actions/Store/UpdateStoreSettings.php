<?php

namespace App\Actions\Store;

use App\Exceptions\BusinessRuleException;
use App\Models\PricingPolicy;
use App\Models\Store;
use App\Models\StoreSetting;
use App\Models\User;
use App\Services\AuditRecorder;
use App\Support\Money;
use Illuminate\Support\Facades\DB;

final class UpdateStoreSettings
{
    private const AUDITED = ['small_parcel_fee', 'medium_parcel_fee', 'max_parcel_capacity', 'deferred_cod_enabled', 'max_deferred_cod_amount', 'deferred_cod_premium_rate', 'digital_cod_prefunding_enabled', 'cod_conversion_enabled', 'cod_conversion_rate', 'max_digital_cod_amount', 'mixed_cod_funding_enabled'];

    public function __construct(private readonly AuditRecorder $audit) {}

    /** @param array<string, mixed> $data */
    public function handle(User $actor, Store $store, array $data): Store
    {
        return DB::transaction(function () use ($actor, $store, $data): Store {
            // Lock order shared with the policy save: users -> policy anchor -> store_settings.
            User::query()->whereKey($actor->id)->lockForUpdate()->firstOrFail();
            $this->ensureWithinPolicy(PricingPolicy::lockCurrent(), $data);
            $settings = StoreSetting::query()->where('store_id', $store->id)->lockForUpdate()->firstOrFail();
            $obligated = (int) $settings->current_parcel_count + (int) $settings->reserved_parcel_count;
            if ((int) $data['max_parcel_capacity'] < $obligated) {
                throw new BusinessRuleException('CAPACITY_BELOW_OBLIGATIONS', 'Capacity cannot be lower than held and reserved parcels.', 409);
            }

            $before = $settings->only(self::AUDITED);
            $settings->update([
                'small_parcel_fee' => $data['small_parcel_fee'],
                'medium_parcel_fee' => $data['medium_parcel_fee'],
                'max_parcel_capacity' => $data['max_parcel_capacity'],
                'deferred_cod_enabled' => $data['deferred_cod_enabled'],
                'max_deferred_cod_amount' => $data['deferred_cod_enabled'] ? $data['max_deferred_cod_amount'] : 0,
                'deferred_cod_premium_rate' => $data['deferred_cod_enabled'] ? $data['deferred_cod_premium_rate'] : 0,
                'digital_cod_prefunding_enabled' => $data['digital_cod_prefunding_enabled'],
                'cod_conversion_enabled' => $data['digital_cod_prefunding_enabled'] && $data['cod_conversion_enabled'],
                'cod_conversion_rate' => $data['digital_cod_prefunding_enabled'] && $data['cod_conversion_enabled'] ? $data['cod_conversion_rate'] : 0,
                'max_digital_cod_amount' => $data['digital_cod_prefunding_enabled'] ? $data['max_digital_cod_amount'] : 0,
                'mixed_cod_funding_enabled' => $data['digital_cod_prefunding_enabled'] && $data['mixed_cod_funding_enabled'],
                'lock_version' => $settings->lock_version + 1,
            ]);

            $store->operatingHours()->delete();
            $store->operatingHours()->createMany(collect($data['operating_hours'])->map(fn (array $hours): array => [
                'weekday' => $hours['weekday'],
                'is_closed' => $hours['is_closed'],
                'opens_at' => $hours['is_closed'] ? null : $hours['opens_at'],
                'closes_at' => $hours['is_closed'] ? null : $hours['closes_at'],
            ])->all());

            // A wallet the owner removed is left out of the list. Accepted bookings keep their own
            // receiver snapshot, so deleting the row never changes where a shopper already pays.
            $removed = $store->paymentMethods()->whereNotIn('method', collect($data['payment_methods'])->pluck('method')->all());
            $removedMethods = $removed->pluck('method')->map->value->values()->all();
            $removed->delete();
            foreach ($data['payment_methods'] as $method) {
                $store->paymentMethods()->updateOrCreate(['method' => $method['method']], [
                    'is_enabled' => $method['is_enabled'],
                    'account_identifier' => $method['account_identifier'] ?? null,
                    'instructions' => $method['instructions'] ?? null,
                ]);
            }

            $this->audit->record($actor, $store, 'store.settings.updated', metadata: [
                'before' => $before,
                'after' => $settings->only(self::AUDITED),
                'enabled_payment_methods' => collect($data['payment_methods'])->where('is_enabled', true)->pluck('method')->values()->all(),
                'removed_payment_methods' => $removedMethods,
                'operating_hours_replaced' => true,
            ]);

            return $store->fresh(['settings', 'operatingHours', 'paymentMethods']);
        });
    }

    /**
     * The request validated against the policy it read; this re-checks against the version now
     * locked, so a policy save that committed in between cannot leave this store out of range.
     *
     * @param  array<string, mixed>  $data
     */
    private function ensureWithinPolicy(PricingPolicy $policy, array $data): void
    {
        $inRange = fn (string $value, string $minimum, string $maximum): bool => Money::toCents($value) >= Money::toCents($minimum) && Money::toCents($value) <= Money::toCents($maximum);
        $conversionEnabled = $data['digital_cod_prefunding_enabled'] && $data['cod_conversion_enabled'];

        $valid = $inRange((string) $data['small_parcel_fee'], $policy->small_fee_min, $policy->small_fee_max)
            && $inRange((string) $data['medium_parcel_fee'], $policy->medium_fee_min, $policy->medium_fee_max)
            && (! $conversionEnabled || $inRange((string) $data['cod_conversion_rate'], $policy->conversion_rate_min, $policy->conversion_rate_max))
            && (! $data['deferred_cod_enabled'] || $inRange((string) $data['deferred_cod_premium_rate'], $policy->deferred_premium_rate_min, $policy->deferred_premium_rate_max));

        if (! $valid) {
            throw new BusinessRuleException('PRICING_POLICY_CHANGED', 'The system price ranges changed while you were saving. Review your prices and try again.', 409);
        }
    }
}
