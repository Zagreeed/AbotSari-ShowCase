<?php

namespace App\Services\Admin;

use App\Actions\Support\RunIdempotently;
use App\Enums\BookingStatus;
use App\Enums\DeferredCodStatus;
use App\Enums\UserRole;
use App\Exceptions\BusinessRuleException;
use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\DeferredCodRecord;
use App\Models\Rating;
use App\Models\Store;
use App\Models\User;
use App\Notifications\ProfileChangedByAdmin;
use App\Services\Account\DeactivationGuard;
use App\Support\Money;
use Illuminate\Database\Eloquent\Builder;

final class AccountOversightService
{
    private const FIELD_NAMES = ['first_name' => 'first name', 'last_name' => 'last name', 'mobile_number' => 'mobile number'];

    public function __construct(private RunIdempotently $idempotency, private AdminActivityRecorder $activity, private DeactivationGuard $guard) {}

    /**
     * The account list with each shopper's booking count and overdue Deferred COD.
     *
     * @param  array<string, mixed>  $filters  validated AccountIndexRequest input
     * @param  list<int>  $ids
     * @return Builder<User>
     */
    public function filtered(array $filters, array $ids = []): Builder
    {
        $overdue = fn (string $aggregate) => DeferredCodRecord::query()->overdue()->withShopper()
            ->whereColumn('shopper_profiles.user_id', 'users.id')->selectRaw($aggregate);
        $query = User::query()
            ->select(['id', 'first_name', 'last_name', 'email', 'mobile_number', 'role', 'is_active', 'email_verified_at', 'deactivated_at', 'created_at', 'updated_at'])
            ->addSelect([
                'bookings_count' => Booking::query()->join('shopper_profiles', 'shopper_profiles.id', '=', 'bookings.shopper_profile_id')
                    ->whereColumn('shopper_profiles.user_id', 'users.id')->selectRaw('COUNT(*)'),
                'cod_overdue_amount' => $overdue(DeferredCodRecord::OWED_SUM_SQL),
                'cod_overdue_since' => $overdue('MIN(deferred_cod_records.reimbursement_due_at)'),
            ]);
        if (isset($filters['role'])) {
            $query->where('role', $filters['role']);
        }
        match ($filters['filter'] ?? null) {
            'active' => $query->where('is_active', true),
            'deactivated' => $query->where('is_active', false),
            'not_verified' => $query->whereNull('email_verified_at'),
            'cod_overdue' => $query->whereHas('shopperProfile.bookings.parcels.deferredCodRecord', fn ($records) => $records->overdue()),
            default => null,
        };
        if ($ids !== []) {
            $query->whereIn('id', $ids);
        }
        if (isset($filters['search'])) {
            // ponytail: a leading-wildcard scan; a full-text index or search column when account volume requires it.
            $pattern = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $filters['search']).'%';
            $query->where(function (Builder $builder) use ($pattern): void {
                $builder->whereRaw("email LIKE ? ESCAPE '!'", [$pattern])
                    ->orWhereRaw("first_name LIKE ? ESCAPE '!'", [$pattern])
                    ->orWhereRaw("last_name LIKE ? ESCAPE '!'", [$pattern]);
            });
        }
        match ($filters['sort'] ?? null) {
            'oldest' => $query->oldest('created_at'),
            'name' => $query->orderBy('first_name')->orderBy('last_name'),
            '-name' => $query->orderByDesc('first_name')->orderByDesc('last_name'),
            default => $query->latest('created_at'),
        };

        return $query->orderBy('id');
    }

    /** @return array{all: int, active: int, not_verified: int, deactivated: int, cod_overdue: array{count: int, amount: string}} */
    public function counts(?string $role): array
    {
        $accounts = User::query()->when($role, fn ($query) => $query->where('role', $role));
        $owed = Money::toCents((string) (DeferredCodRecord::query()->overdue()->selectRaw(DeferredCodRecord::OWED_SUM_SQL.' as owed')->value('owed') ?? '0'));

        return [
            'all' => (clone $accounts)->count(),
            'active' => (clone $accounts)->where('is_active', true)->count(),
            'not_verified' => (clone $accounts)->whereNull('email_verified_at')->count(),
            'deactivated' => (clone $accounts)->where('is_active', false)->count(),
            'cod_overdue' => [
                'count' => (clone $accounts)->whereHas('shopperProfile.bookings.parcels.deferredCodRecord', fn ($records) => $records->overdue())->count(),
                'amount' => Money::formatCents($role === null || $role === UserRole::Shopper->value ? $owed : 0),
            ],
        ];
    }

    /**
     * A shopper's bookings, ratings, open Deferred COD and most-used stores, for the account page.
     * Null for anyone without a shopper profile.
     *
     * @return array{bookings: int, completed: int, ratings_left: int, by_type: array<string, int>, money_owed: array{amount: string, due_at: string|null, overdue: bool, store: array{id: int, name: string}|null}|null, top_stores: list<array{id: int, name: string, bookings: int}>}|null
     */
    public function activity(User $account): ?array
    {
        $profile = $account->shopperProfile;
        if ($profile === null) {
            return null;
        }
        $bookings = Booking::query()->where('shopper_profile_id', $profile->id);
        // Owed once the store has paid the courier for them; before that the shopper owes nothing yet.
        $owed = DeferredCodRecord::query()->withShopper()->where('shopper_profiles.id', $profile->id)
            ->where('deferred_cod_records.status', DeferredCodStatus::PaidByStore->value);
        $first = (clone $owed)->orderBy('deferred_cod_records.reimbursement_due_at')
            ->first(['deferred_cod_records.reimbursement_due_at', 'bookings.store_id']);
        $top = (clone $bookings)->groupBy('store_id')->selectRaw('store_id, COUNT(*) as aggregate')
            ->orderByDesc('aggregate')->orderBy('store_id')->limit(3)->pluck('aggregate', 'store_id');
        $names = Store::withTrashed()->whereKey($first ? $top->keys()->push($first->store_id) : $top->keys())->pluck('name', 'id');

        return [
            'bookings' => (clone $bookings)->count(),
            'completed' => (clone $bookings)->where('status', BookingStatus::Completed->value)->count(),
            'ratings_left' => Rating::query()->where('shopper_profile_id', $profile->id)->count(),
            'by_type' => (clone $bookings)->groupBy('booking_type')->selectRaw('booking_type, COUNT(*) as aggregate')
                ->pluck('aggregate', 'booking_type')->map(fn ($count): int => (int) $count)->all(),
            'money_owed' => $first === null ? null : [
                'amount' => Money::formatCents(Money::toCents((string) ($owed->selectRaw(DeferredCodRecord::OWED_SUM_SQL.' as owed')->value('owed') ?? '0'))),
                'due_at' => $first->reimbursement_due_at?->toIso8601String(),
                'overdue' => $first->reimbursement_due_at?->isPast() === true,
                'store' => isset($names[$first->store_id]) ? ['id' => (int) $first->store_id, 'name' => $names[$first->store_id]] : null,
            ],
            'top_stores' => $top->map(fn ($count, $storeId): array => ['id' => (int) $storeId, 'name' => (string) ($names[$storeId] ?? 'Removed store'), 'bookings' => (int) $count])->values()->all(),
        ];
    }

    /** @return list<array{actor: array{id: int, name: string}|null, fields: list<string>, reason: string|null, occurred_at: string|null}> */
    public function profileEdits(User $account): array
    {
        return AuditLog::query()->with('actor:id,first_name,last_name')->where('subject_type', User::class)->where('subject_id', $account->id)
            ->where('action', 'account.profile_updated')->oldest('occurred_at')->oldest('id')->get()
            ->map(fn (AuditLog $log): array => [
                'actor' => $log->actor ? ['id' => (int) $log->actor->id, 'name' => (string) $log->actor->name] : null,
                'fields' => array_values(array_filter((array) ($log->metadata['fields'] ?? []), 'is_string')),
                'reason' => is_string($log->metadata['reason'] ?? null) ? $log->metadata['reason'] : null,
                'occurred_at' => $log->occurred_at?->toIso8601String(),
            ])->all();
    }

    /** @param array{first_name: string, last_name: string, mobile_number: string} $fields */
    public function updateProfile(User $administrator, User $account, array $fields, string $reason, string $key): User
    {
        /** @var User $result */
        $result = $this->idempotency->model($administrator, 'admin.account.edit', $key, ['user_id' => $account->id, ...$fields, 'reason' => $reason], function () use ($administrator, $account, $fields, $reason): User {
            $locked = User::query()->lockForUpdate()->findOrFail($account->id);
            $this->ensureNotAdministrator($locked);
            if ($locked->role !== UserRole::Shopper) {
                throw new BusinessRuleException('ACCOUNT_NOT_EDITABLE', 'Only shopper profiles are edited here. Store owners change theirs in the store app.', 409);
            }
            $before = $locked->only(array_keys($fields));
            $locked->fill($fields);
            $changed = array_keys($locked->getDirty());
            if ($changed === []) {
                return $locked;
            }
            $locked->save();
            $this->activity->audit($administrator, $locked, 'account.profile_updated', [
                'fields' => $changed,
                'before' => array_intersect_key($before, array_flip($changed)),
                'after' => $locked->only($changed),
                'reason' => $reason,
            ]);
            $locked->notify(new ProfileChangedByAdmin(array_map(fn (string $field): string => self::FIELD_NAMES[$field], $changed)));

            return $locked;
        });

        return $this->load($result);
    }

    public function deactivate(User $administrator, User $account, string $reason, string $key): User
    {
        /** @var User $result */
        $result = $this->idempotency->model($administrator, 'admin.account.deactivate', $key, ['user_id' => $account->id, 'reason' => $reason], function () use ($administrator, $account, $reason): User {
            $locked = User::query()->with(['shopperProfile', 'storeOwnerProfile'])->lockForUpdate()->findOrFail($account->id);
            $this->ensureNotAdministrator($locked);
            if (! $locked->is_active) {
                return $locked;
            }
            // The same checks as self-service deactivation, so head office can't strand a booking or money owed.
            if ($reasons = $this->guard->reasons($locked)) {
                throw new BusinessRuleException('ACCOUNT_HAS_ACTIVE_OBLIGATIONS', 'This account has active operational or payment obligations.', 409, ['reasons' => $reasons]);
            }

            $locked->update(['is_active' => false, 'deactivated_at' => now()]);
            $locked->accountStatusHistories()->create([
                'actor_user_id' => $administrator->id,
                'from_status' => 'active',
                'to_status' => 'inactive',
                'reason' => $reason,
                'occurred_at' => now(),
            ]);
            $locked->tokens()->delete();
            $locked->devices()->whereNull('revoked_at')->update(['revoked_at' => now()]);
            $this->activity->audit($administrator, $locked, 'account.deactivated', ['reason' => $reason]);

            return $locked;
        });

        return $this->load($result);
    }

    public function reactivate(User $administrator, User $account, string $reason, string $key): User
    {
        /** @var User $result */
        $result = $this->idempotency->model($administrator, 'admin.account.reactivate', $key, ['user_id' => $account->id, 'reason' => $reason], function () use ($administrator, $account, $reason): User {
            $locked = User::query()->lockForUpdate()->findOrFail($account->id);
            $this->ensureNotAdministrator($locked);
            if ($locked->is_active) {
                return $locked;
            }
            $locked->update(['is_active' => true, 'deactivated_at' => null]);
            $locked->accountStatusHistories()->create([
                'actor_user_id' => $administrator->id,
                'from_status' => 'inactive',
                'to_status' => 'active',
                'reason' => $reason,
                'occurred_at' => now(),
            ]);
            $this->activity->audit($administrator, $locked, 'account.reactivated', ['reason' => $reason]);

            return $locked;
        });

        return $this->load($result);
    }

    /** Administrator access is granted and revoked only through the admin:* console commands. */
    private function ensureNotAdministrator(User $account): void
    {
        if ($account->role === UserRole::Administrator) {
            throw new BusinessRuleException('ADMINISTRATOR_MANAGED_BY_CONSOLE', 'Administrator accounts are managed outside the admin console.', 409);
        }
    }

    public function load(User $user): User
    {
        return User::query()->with(['shopperProfile', 'accountStatusHistories' => fn ($query) => $query->with('actor:id,first_name,last_name')->oldest('occurred_at')->oldest('id')])->findOrFail($user->id);
    }
}
