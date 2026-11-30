<?php

namespace App\Http\Resources;

use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AdminAccountResource extends JsonResource
{
    /** @var array{activity: array<string, mixed>|null, profile_edits: list<array<string, mixed>>}|null */
    private ?array $detail = null;

    /** Adds the account page's extras (AccountOversightService::activity and ::profileEdits). */
    public function withDetail(array $detail): static
    {
        $this->detail = $detail;

        return $this;
    }

    public function toArray(Request $request): array
    {
        $listed = array_key_exists('bookings_count', $this->resource->getAttributes());

        return [
            'id' => (int) $this->id,
            'name' => $this->name,
            'first_name' => $this->first_name,
            'last_name' => $this->last_name,
            'email' => $this->email,
            /** @var string|null */
            'mobile_number' => $this->mobile_number,
            'role' => $this->role->value,
            'is_active' => (bool) $this->is_active,
            'email_verified' => $this->email_verified_at !== null,
            'deactivated_at' => $this->deactivated_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            /** List rows only. */
            'bookings_count' => $this->when($listed, fn (): int => (int) $this->bookings_count),
            /** List rows only: overdue Deferred COD, or null when nothing is overdue. */
            'cod_overdue' => $this->when($listed, fn (): ?array => $this->cod_overdue_amount === null ? null : [
                'amount' => Money::formatCents(Money::toCents((string) $this->cod_overdue_amount)),
                'since' => $this->cod_overdue_since === null ? null : now()->parse($this->cod_overdue_since, 'UTC')->toIso8601String(),
            ]),
            /** @var list<array{from: string, to: string, reason: string|null, actor: array{id: int, name: string}|null, occurred_at: string|null}> */
            'status_history' => $this->whenLoaded('accountStatusHistories', fn (): array => $this->accountStatusHistories->map(fn ($history): array => [
                'from' => (string) $history->from_status,
                'to' => (string) $history->to_status,
                'reason' => $history->reason,
                'actor' => $history->actor ? ['id' => (int) $history->actor->id, 'name' => (string) $history->actor->name] : null,
                'occurred_at' => $history->occurred_at?->toIso8601String(),
            ])->all()),
            /**
             * Account page only; null for anyone who isn't a shopper.
             *
             * @var array{bookings: int, completed: int, ratings_left: int, by_type: array<string, int>, money_owed: array{amount: string, due_at: string|null, overdue: bool, store: array{id: int, name: string}|null}|null, top_stores: list<array{id: int, name: string, bookings: int}>}|null
             */
            'activity' => $this->when($this->detail !== null, fn () => $this->detail['activity']),
            /**
             * Account page only: profile changes made by head office, oldest first.
             *
             * @var list<array{actor: array{id: int, name: string}|null, fields: list<string>, reason: string|null, occurred_at: string|null}>
             */
            'profile_edits' => $this->when($this->detail !== null, fn () => $this->detail['profile_edits']),
        ];
    }
}
