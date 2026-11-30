<?php

namespace App\Services\Admin;

use App\Actions\Support\RunIdempotently;
use App\Models\PricingPolicy;
use App\Models\StoreSetting;
use App\Models\User;
use App\Support\Money;
use LogicException;

/**
 * Saves a new pricing policy version and, in the same transaction, clamps every store setting
 * that falls outside it (ABOTSARI_PRICING_MODEL.md 4.5). Stores already inside the range are
 * never touched, and a disabled rate feature stays at 0.
 */
final class PricingPolicyManagementService
{
    /** Store setting => [policy minimum field, policy maximum field]. */
    private const CLAMPED = [
        'small_parcel_fee' => ['small_fee_min', 'small_fee_max'],
        'medium_parcel_fee' => ['medium_fee_min', 'medium_fee_max'],
        'cod_conversion_rate' => ['conversion_rate_min', 'conversion_rate_max'],
        'deferred_cod_premium_rate' => ['deferred_premium_rate_min', 'deferred_premium_rate_max'],
    ];

    public function __construct(private RunIdempotently $idempotency, private AdminActivityRecorder $activity) {}

    /**
     * @param  array<string, string|int>  $candidate
     * @return array{stores_affected: int, per_field: array{small_parcel_fee: int, medium_parcel_fee: int, cod_conversion_rate: int, deferred_cod_premium_rate: int}}
     */
    public function preview(array $candidate): array
    {
        $perField = array_fill_keys(array_keys(self::CLAMPED), 0);
        $affected = 0;
        StoreSetting::query()->orderBy('id')->each(function (StoreSetting $settings) use ($candidate, &$perField, &$affected): void {
            $changes = $this->clampChanges($settings, $candidate);
            $affected += $changes === [] ? 0 : 1;
            foreach (array_keys($changes) as $field) {
                $perField[$field]++;
            }
        });

        return ['stores_affected' => $affected, 'per_field' => $perField];
    }

    /** @param  array<string, string|int>  $candidate */
    public function save(User $administrator, array $candidate, string $reason, string $key): PricingPolicy
    {
        // Owners who will be notified are locked up front with the administrator, keeping the
        // global order users -> idempotency key -> policy anchor -> store_settings.
        $ownerUserIds = StoreSetting::query()->with('store.owner')->get()
            ->filter(fn (StoreSetting $settings): bool => $this->clampChanges($settings, $candidate) !== [])
            ->map(fn (StoreSetting $settings): int => (int) $settings->store->owner->user_id)
            ->unique()->values()->all();

        /** @var PricingPolicy $policy */
        $policy = $this->idempotency->model(
            $administrator,
            'admin.pricing-policy.save',
            $key,
            [...$candidate, 'reason' => $reason],
            function () use ($administrator, $candidate, $reason): PricingPolicy {
                $current = PricingPolicy::lockCurrent();
                $version = $current->version + 1;
                $adjusted = 0;

                // ponytail: locks every store_settings row for the length of a policy save; fine
                // for a rare admin action, narrow to out-of-range rows if it ever contends.
                $allSettings = StoreSetting::query()->orderBy('id')->lockForUpdate()->get()->load('store.owner.user');
                foreach ($allSettings as $settings) {
                    $changes = $this->clampChanges($settings, $candidate);
                    if ($changes === []) {
                        continue;
                    }
                    $settings->update([...array_map(fn (array $change): string => $change['new'], $changes), 'lock_version' => $settings->lock_version + 1]);
                    if (Money::toCents((string) $settings->medium_parcel_fee) < Money::toCents((string) $settings->small_parcel_fee)) {
                        // 4.2 keeps medium_fee_min >= small_fee_min and medium_fee_max >= small_fee_max,
                        // so a store that satisfied medium >= small still does after clamping.
                        throw new LogicException("Clamping store settings {$settings->id} priced a medium parcel below a small one.");
                    }
                    $this->activity->audit($administrator, $settings->store, 'store.settings.clamped', ['policy_version' => $version, 'changes' => $changes]);
                    $this->activity->notify(
                        $settings->store->owner->user,
                        'store_settings.prices_adjusted',
                        'Your prices were adjusted',
                        'AbotSari changed the allowed price ranges, so your store prices were moved into the new range. Review them in your store settings.',
                        ['store_id' => $settings->store_id, 'policy_version' => $version],
                    );
                    $adjusted++;
                }

                $policy = PricingPolicy::create([
                    ...$candidate,
                    'version' => $version,
                    'reason' => $reason,
                    'actor_user_id' => $administrator->id,
                    'stores_adjusted' => $adjusted,
                ]);
                $this->activity->audit($administrator, $policy, 'pricing_policy.saved', [
                    'before' => $current->only([...PricingPolicy::FEE_FIELDS, ...PricingPolicy::RATE_FIELDS, 'welcome_credits', 'version']),
                    'after' => $policy->only([...PricingPolicy::FEE_FIELDS, ...PricingPolicy::RATE_FIELDS, 'welcome_credits', 'version']),
                    'stores_adjusted' => $adjusted,
                ]);

                return $policy;
            },
            $ownerUserIds,
        );

        return $policy;
    }

    /**
     * @param  array<string, string|int>  $candidate
     * @return array<string, array{old: string, new: string}> only the fields that move
     */
    private function clampChanges(StoreSetting $settings, array $candidate): array
    {
        $changes = [];
        foreach (self::CLAMPED as $field => [$minimumField, $maximumField]) {
            $enabled = match ($field) {
                'cod_conversion_rate' => $settings->digital_cod_prefunding_enabled && $settings->cod_conversion_enabled,
                'deferred_cod_premium_rate' => $settings->deferred_cod_enabled,
                default => true,
            };
            if (! $enabled) {
                continue;
            }
            $value = Money::toCents((string) $settings->{$field});
            $clamped = max(Money::toCents((string) $candidate[$minimumField]), min($value, Money::toCents((string) $candidate[$maximumField])));
            if ($clamped !== $value) {
                $changes[$field] = ['old' => Money::formatCents($value), 'new' => Money::formatCents($clamped)];
            }
        }

        return $changes;
    }
}
