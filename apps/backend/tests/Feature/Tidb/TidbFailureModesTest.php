<?php

use App\Actions\Support\IdempotentTransactionRetryDecider;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Symfony\Component\Process\Process;

uses()->group('tidb-failure-modes');

function tidbFailureModeAvailable(): bool
{
    if (DB::getDriverName() !== 'mysql') {
        expect(DB::getDriverName())->toBe('sqlite');

        return false;
    }

    $version = (string) ((array) DB::selectOne('SELECT VERSION() AS version'))['version'];
    expect(strtolower($version))->toContain('tidb');

    return true;
}

/** @return array{outcome: string, code: int} */
function tidbFailureEnvelope(Process $process): array
{
    $process->wait();
    expect($process->isSuccessful())->toBeTrue($process->getErrorOutput());

    return json_decode($process->getOutput(), true, flags: JSON_THROW_ON_ERROR);
}

function tidbFailureWorker(string $mode, int $first, ?int $second = null, ?string $barrier = null, string $worker = 'a'): Process
{
    return new Process([
        PHP_BINARY,
        base_path('tests/Support/tidb_failure_worker.php'),
        $mode,
        (string) $first,
        $second === null ? '' : (string) $second,
        $barrier ?? '',
        $worker,
    ], base_path(), timeout: 20);
}

it('captures a real reverse-order TiDB deadlock envelope', function () {
    if (! tidbFailureModeAvailable()) {
        return;
    }

    [$first, $second] = [User::factory()->create(), User::factory()->create()];
    $barrier = storage_path('framework/testing/tidb-deadlock-'.Str::uuid());
    File::ensureDirectoryExists($barrier);

    try {
        $a = tidbFailureWorker('deadlock', $first->id, $second->id, $barrier, 'a');
        $b = tidbFailureWorker('deadlock', $second->id, $first->id, $barrier, 'b');
        $a->start();
        $b->start();
        $envelopes = [tidbFailureEnvelope($a), tidbFailureEnvelope($b)];

        expect(collect($envelopes)->where('outcome', 'committed')->count())->toBe(1)
            ->and(collect($envelopes)->where('code', 1213)->count())->toBe(1);
    } finally {
        File::deleteDirectory($barrier);
    }
});

it('captures a session-scoped TiDB lock wait timeout envelope', function () {
    if (! tidbFailureModeAvailable()) {
        return;
    }

    $user = User::factory()->create();
    DB::beginTransaction();
    DB::table('users')->where('id', $user->id)->lockForUpdate()->first();

    try {
        $worker = tidbFailureWorker('lock-timeout', $user->id);
        $worker->start();
        $envelope = tidbFailureEnvelope($worker);
        expect($envelope)->toMatchArray(['outcome' => 'failed', 'code' => 1205]);
    } finally {
        DB::rollBack();
    }
});

it('captures the isolated optimistic TiDB write-conflict envelope', function () {
    if (! tidbFailureModeAvailable()) {
        return;
    }

    $user = User::factory()->create();
    $barrier = storage_path('framework/testing/tidb-optimistic-'.Str::uuid());
    File::ensureDirectoryExists($barrier);

    try {
        $a = tidbFailureWorker('optimistic', $user->id, null, $barrier, 'a');
        $b = tidbFailureWorker('optimistic', $user->id, null, $barrier, 'b');
        $a->start();
        $b->start();
        $envelopes = [tidbFailureEnvelope($a), tidbFailureEnvelope($b)];

        $sanitizedEnvelope = json_encode($envelopes, JSON_THROW_ON_ERROR);
        expect(collect($envelopes)->where('outcome', 'committed')->count())->toBe(1, $sanitizedEnvelope)
            ->and(collect($envelopes)->whereIn('code', [8002, 8005, 9007])->count())->toBe(1, $sanitizedEnvelope);

        if (collect($envelopes)->where('code', 9007)->isNotEmpty()) {
            expect(app(IdempotentTransactionRetryDecider::class)->shouldRetry(
                new RuntimeException('SQLSTATE[HY000]: General error: 9007 isolated optimistic write conflict'),
            ))->toBeFalse();
        }
    } finally {
        File::deleteDirectory($barrier);
    }
});

it('records deterministic connection-loss retry coverage without requiring process privilege', function () {
    $decider = app(IdempotentTransactionRetryDecider::class);
    expect($decider->isLostConnection(new RuntimeException('SQLSTATE[08S01]: Communication link failure')))->toBeTrue();
});
