<?php

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

require dirname(__DIR__, 2).'/vendor/autoload.php';

$app = require dirname(__DIR__, 2).'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

[$script, $mode, $firstId, $secondId, $barrier, $worker] = array_pad($argv, 6, '');

function failureCode(Throwable $exception): int
{
    if ($exception instanceof QueryException && isset($exception->errorInfo[1])) {
        return (int) $exception->errorInfo[1];
    }

    $previous = $exception->getPrevious();
    if ($previous instanceof PDOException && isset($previous->errorInfo[1])) {
        return (int) $previous->errorInfo[1];
    }

    if (preg_match('/(?:General error:\s*|ERROR\s+)(\d+)\b/i', $exception->getMessage(), $matches) === 1) {
        return (int) $matches[1];
    }

    if (str_contains($exception->getMessage(), 'Write Conflict, txnStartTS is stale')) {
        return 8005;
    }

    return (int) $exception->getCode();
}

try {
    DB::statement('SET SESSION innodb_lock_wait_timeout = 2');
    if ($mode === 'optimistic') {
        DB::statement("SET SESSION tidb_txn_mode = 'optimistic'");
    }

    DB::beginTransaction();
    $query = DB::table('users')->where('id', (int) $firstId);
    if ($mode !== 'optimistic') {
        $query->lockForUpdate();
    }
    $query->first();

    if ($barrier !== '') {
        file_put_contents($barrier.DIRECTORY_SEPARATOR.$worker.'.ready', 'ready');
        $other = $worker === 'a' ? 'b' : 'a';
        $deadline = microtime(true) + 10;
        while (! is_file($barrier.DIRECTORY_SEPARATOR.$other.'.ready')) {
            if (microtime(true) >= $deadline) {
                throw new RuntimeException('barrier_timeout');
            }
            usleep(10_000);
        }
    }

    if ($secondId !== '') {
        DB::table('users')->where('id', (int) $secondId)->lockForUpdate()->first();
    }
    DB::table('users')->where('id', (int) $firstId)->update(['updated_at' => now()]);
    DB::commit();

    echo json_encode(['outcome' => 'committed', 'code' => 0], JSON_THROW_ON_ERROR);
} catch (Throwable $exception) {
    if (DB::transactionLevel() > 0) {
        DB::rollBack();
    }

    echo json_encode(['outcome' => 'failed', 'code' => failureCode($exception)], JSON_THROW_ON_ERROR);
}
