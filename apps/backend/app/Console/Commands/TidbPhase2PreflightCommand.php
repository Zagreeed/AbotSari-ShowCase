<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Database\ConnectionInterface;
use Illuminate\Support\Facades\DB;
use PDO;
use Throwable;

final class TidbPhase2PreflightCommand extends Command
{
    protected $signature = 'tidb:phase2:preflight {--expected-database= : Exact disposable database name}';

    protected $description = 'Fail-closed, read-only TiDB Phase 2 safety preflight';

    public function handle(): int
    {
        $expectedDatabase = (string) $this->option('expected-database');
        $checks = $this->configurationChecks($expectedDatabase);

        if (in_array(false, $checks, true)) {
            return $this->failPreflight('configuration_boundary_rejected', $checks);
        }

        try {
            $connection = DB::connection();
            $identity = $this->databaseIdentity($connection);
            $checks += [
                'server_is_tidb' => str_contains(strtolower($identity['server_version']), 'tidb'),
                'database_matches' => hash_equals($expectedDatabase, $identity['database']),
                'tls_negotiated' => $identity['tls_cipher'] !== '' && $identity['tls_protocol'] !== '',
                'account_non_root' => ! $identity['is_root'],
                'account_database_scoped' => $identity['database_scoped'],
                'pessimistic_transactions' => strtolower($identity['transaction_mode']) === 'pessimistic',
            ];
        } catch (Throwable) {
            return $this->failPreflight('connection_inspection_failed', $checks);
        }

        if (in_array(false, $checks, true)) {
            return $this->failPreflight('database_boundary_rejected', $checks);
        }

        $this->components->info('TiDB Phase 2 preflight passed.');
        $this->table(['identifier', 'value'], [
            ['server_family', 'tidb'],
            ['server_version', $identity['server_version']],
            ['database', $identity['database']],
            ['tls_protocol', $identity['tls_protocol']],
            ['tls_cipher', $identity['tls_cipher']],
            ['grant_count', (string) $identity['grant_count']],
            ['transaction_mode', $identity['transaction_mode']],
        ]);

        return self::SUCCESS;
    }

    /** @return array{environment_testing: bool, driver_mysql: bool, expected_database_supplied: bool, ca_absolute: bool, ca_readable: bool, certificate_verification_enabled: bool, configured_database_matches: bool} */
    private function configurationChecks(string $expectedDatabase): array
    {
        $ca = (string) config('database.connections.mysql.tls_ca', '');
        $options = (array) config('database.connections.mysql.options', []);

        return [
            'environment_testing' => app()->environment('testing'),
            'driver_mysql' => (string) config('database.default') === 'mysql',
            'expected_database_supplied' => $expectedDatabase !== '',
            'ca_absolute' => preg_match('/^(?:[A-Za-z]:[\\\\\/]|\/)/', $ca) === 1,
            'ca_readable' => $ca !== '' && is_file($ca) && is_readable($ca),
            'certificate_verification_enabled' => ($options[PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT] ?? null) === true,
            'configured_database_matches' => $expectedDatabase !== ''
                && hash_equals($expectedDatabase, (string) config('database.connections.mysql.database')),
        ];
    }

    /** @return array{server_version: string, database: string, tls_protocol: string, tls_cipher: string, transaction_mode: string, is_root: bool, database_scoped: bool, grant_count: int} */
    private function databaseIdentity(ConnectionInterface $connection): array
    {
        $version = (array) $connection->selectOne('SELECT VERSION() AS server_version');
        $database = (array) $connection->selectOne('SELECT DATABASE() AS selected_database');
        $transaction = (array) $connection->selectOne('SELECT @@tidb_txn_mode AS transaction_mode');
        $account = (array) $connection->selectOne("SELECT SUBSTRING_INDEX(CURRENT_USER(), '@', 1) = 'root' AS is_root");
        $statusRows = $connection->select("SHOW SESSION STATUS WHERE Variable_name IN ('Ssl_cipher', 'Ssl_version')");
        $status = [];
        foreach ($statusRows as $row) {
            $values = array_values((array) $row);
            $status[(string) ($values[0] ?? '')] = (string) ($values[1] ?? '');
        }

        $selectedDatabase = (string) ($database['selected_database'] ?? '');
        $grantRows = $connection->select('SHOW GRANTS FOR CURRENT_USER');
        $grants = array_map(static function (object $row): string {
            return (string) (array_values((array) $row)[0] ?? '');
        }, $grantRows);

        return [
            'server_version' => (string) ($version['server_version'] ?? ''),
            'database' => $selectedDatabase,
            'tls_protocol' => (string) ($status['Ssl_version'] ?? ''),
            'tls_cipher' => (string) ($status['Ssl_cipher'] ?? ''),
            'transaction_mode' => (string) ($transaction['transaction_mode'] ?? ''),
            'is_root' => (bool) ($account['is_root'] ?? true),
            'database_scoped' => $this->grantsAreDatabaseScoped($grants, $selectedDatabase),
            'grant_count' => count($grants),
        ];
    }

    /** @param list<string> $grants */
    private function grantsAreDatabaseScoped(array $grants, string $database): bool
    {
        $quotedDatabase = '`'.str_replace('`', '``', $database).'`.*';
        $hasDatabaseGrant = false;

        foreach ($grants as $grant) {
            if (str_contains($grant, ' ON *.* ') && ! str_starts_with($grant, 'GRANT USAGE ON *.* ')) {
                return false;
            }

            $hasDatabaseGrant = $hasDatabaseGrant || str_contains($grant, " ON {$quotedDatabase} ");
        }

        return $hasDatabaseGrant;
    }

    /** @param array<string, bool> $checks */
    private function failPreflight(string $reason, array $checks): int
    {
        $this->components->error("TiDB Phase 2 preflight failed: {$reason}.");
        $this->table(['check', 'passed'], array_map(
            static fn (string $name, bool $passed): array => [$name, $passed ? 'true' : 'false'],
            array_keys($checks),
            array_values($checks),
        ));

        return self::FAILURE;
    }
}
