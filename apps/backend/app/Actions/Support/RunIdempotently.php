<?php

namespace App\Actions\Support;

use App\Enums\IdempotencyStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\IdempotencyKey;
use App\Models\User;
use Closure;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Throwable;

final class RunIdempotently
{
    private const MAX_TRANSACTION_ATTEMPTS = 3;

    public function __construct(private readonly IdempotentTransactionRetryDecider $retryDecider) {}

    /** @template TModel of Model
     * @param  Closure(): TModel  $operation
     * @return TModel
     */
    public function model(User $user, string $scope, string $key, array $payload, Closure $operation, array $participantUserIds = []): Model
    {
        $hash = $this->requestHash($payload);

        try {
            return $this->runTransaction(function () use ($user, $scope, $key, $hash, $operation, $participantUserIds): Model {
                $this->lockParticipantsAndAssertActorActive($user, $participantUserIds);

                $record = IdempotencyKey::query()
                    ->where('user_id', $user->id)->where('scope', $scope)->where('key', $key)
                    ->lockForUpdate()->first();

                if ($record) {
                    return $this->replay($record, $hash);
                }

                $record = IdempotencyKey::create([
                    'user_id' => $user->id,
                    'scope' => $scope,
                    'key' => $key,
                    'request_hash' => $hash,
                    'status' => IdempotencyStatus::Processing,
                    'locked_until' => now()->addMinute(),
                    'expires_at' => now()->addDay(),
                ]);

                $model = $operation();
                $record->update([
                    'status' => IdempotencyStatus::Completed,
                    'response_code' => 200,
                    'response_body' => json_encode(['model' => $model::class, 'id' => $model->getKey()], JSON_THROW_ON_ERROR),
                    'locked_until' => null,
                ]);

                return $model;
            });
        } catch (UniqueConstraintViolationException) {
            $record = IdempotencyKey::query()
                ->where('user_id', $user->id)->where('scope', $scope)->where('key', $key)
                ->firstOrFail();

            return $this->replay($record, $hash);
        }
    }

    public function replayExistingModel(User $user, string $scope, string $key, array $payload, array $participantUserIds = []): ?Model
    {
        $hash = $this->requestHash($payload);

        return $this->runTransaction(function () use ($user, $scope, $key, $hash, $participantUserIds): ?Model {
            $this->lockParticipantsAndAssertActorActive($user, $participantUserIds);

            $record = IdempotencyKey::query()
                ->where('user_id', $user->id)->where('scope', $scope)->where('key', $key)
                ->lockForUpdate()->first();

            return $record ? $this->replay($record, $hash) : null;
        });
    }

    /** @template TModel of Model
     * @param  Closure(): TModel|null  $operation
     * @return TModel|null
     */
    private function runTransaction(Closure $operation): ?Model
    {
        for ($attempt = 1; $attempt <= self::MAX_TRANSACTION_ATTEMPTS; $attempt++) {
            try {
                return DB::transaction($operation, 1);
            } catch (Throwable $exception) {
                if ($attempt === self::MAX_TRANSACTION_ATTEMPTS || ! $this->retryDecider->shouldRetry($exception)) {
                    throw $exception;
                }

                if ($this->retryDecider->isLostConnection($exception)) {
                    DB::purge();
                    DB::reconnect();
                }

                usleep(random_int(10_000, 40_000) * $attempt);
            }
        }

        throw new \LogicException('The idempotent transaction attempt loop terminated unexpectedly.');
    }

    private function replay(IdempotencyKey $record, string $hash): Model
    {
        if ($record->status === IdempotencyStatus::Failed && $record->response_code === 410) {
            throw new BusinessRuleException('IDEMPOTENCY_CLOSED', 'This request was closed before it completed. Review the latest booking status before starting a new request.', 410);
        }
        if (! hash_equals($record->request_hash, $hash)) {
            throw new BusinessRuleException('IDEMPOTENCY_CONFLICT', 'This idempotency key was already used with different content.', 409);
        }
        if ($record->status !== IdempotencyStatus::Completed || ! $record->response_body) {
            throw new BusinessRuleException('IDEMPOTENCY_IN_PROGRESS', 'This request is already being processed.', 409);
        }

        $reference = json_decode($record->response_body, true, flags: JSON_THROW_ON_ERROR);
        /** @var class-string<Model> $class */
        $class = $reference['model'];

        return $class::query()->lockForUpdate()->findOrFail($reference['id']);
    }

    /** Close only an absent operation while holding the same actor lock as every mutation.
     * Existing results are never cancelled. Closed keys must remain retained, including after expires_at.
     */
    public function closeUnknown(User $user, string $scope, string $key): void
    {
        $this->runTransaction(function () use ($user, $scope, $key): ?Model {
            $this->lockParticipantsAndAssertActorActive($user, []);
            $record = IdempotencyKey::query()->where('user_id', $user->id)
                ->where('scope', $scope)->where('key', $key)->lockForUpdate()->first();
            if (! $record) {
                IdempotencyKey::create([
                    'user_id' => $user->id, 'scope' => $scope, 'key' => $key,
                    'request_hash' => hash('sha256', 'closed'), 'status' => IdempotencyStatus::Failed,
                    'response_code' => 410, 'expires_at' => now()->addDay(),
                ]);
            }

            return null;
        });
    }

    private function assertUserIsActive(User $user): void
    {
        if (! $user->is_active) {
            throw new BusinessRuleException('ACCOUNT_INACTIVE', 'This account is inactive.', 403);
        }
    }

    private function lockParticipantsAndAssertActorActive(User $user, array $participantUserIds): void
    {
        $userIds = collect([...$participantUserIds, $user->id])->map(fn ($id): int => (int) $id)->unique()->sort()->values();
        $lockedUsers = User::query()->whereKey($userIds)->orderBy('id')->lockForUpdate()->get()->keyBy('id');
        $this->assertUserIsActive($lockedUsers->findOrFail($user->id));
    }

    private function requestHash(array $payload): string
    {
        return hash('sha256', json_encode($this->canonicalize($payload), JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES));
    }

    private function canonicalize(mixed $value): mixed
    {
        if (! is_array($value)) {
            return $value;
        }
        if (! array_is_list($value)) {
            ksort($value);
        }

        return array_map(fn (mixed $item): mixed => $this->canonicalize($item), $value);
    }
}
