<?php

use App\Actions\Support\IdempotentTransactionRetryDecider;

it('configures mysql TLS certificate and hostname verification without changing the sqlite default', function () {
    expect(config('database.default'))->toBe('sqlite')
        ->and(config('database.connections.mysql.options.'.PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT))->toBeTrue();
});

it('fails the TiDB preflight closed before connecting outside its testing mysql boundary', function () {
    config()->set('database.connections.mysql.password', 'must-never-appear');

    $this->artisan('tidb:phase2:preflight', ['--expected-database' => 'abotsari_staging'])
        ->expectsOutputToContain('configuration_boundary_rejected')
        ->doesntExpectOutputToContain('must-never-appear')
        ->assertFailed();
});

it('recognizes only bounded idempotent transaction retry envelopes', function () {
    $decider = app(IdempotentTransactionRetryDecider::class);

    expect($decider->shouldRetry(new PDOException('serialization failure', 40001)))->toBeTrue()
        ->and($decider->shouldRetry(new RuntimeException('Deadlock found when trying to get lock; try restarting transaction')))->toBeTrue()
        ->and($decider->shouldRetry(new RuntimeException('Lock wait timeout exceeded; try restarting transaction')))->toBeTrue()
        ->and($decider->shouldRetry(new RuntimeException('SQLSTATE[HY000]: General error: 8005 Write Conflict, txnStartTS is stale')))->toBeTrue()
        ->and($decider->shouldRetry(new RuntimeException('SQLSTATE[HY000]: General error: 8002 SELECT FOR UPDATE cannot be retried after commit conflict')))->toBeTrue()
        ->and($decider->shouldRetry(new RuntimeException('SQLSTATE[08S01]: Communication link failure')))->toBeTrue()
        ->and($decider->shouldRetry(new RuntimeException('SQLSTATE[HY000]: General error: 8005 unknown provider failure')))->toBeFalse()
        ->and($decider->shouldRetry(new RuntimeException('SQLSTATE[HY000]: General error: 1105 unknown failure')))->toBeFalse()
        ->and($decider->shouldRetry(new RuntimeException('Business rule rejected')))->toBeFalse();
});
