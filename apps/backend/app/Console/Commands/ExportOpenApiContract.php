<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;

class ExportOpenApiContract extends Command
{
    protected $signature = 'contract:export {--path= : Override the output path}';

    protected $description = 'Export the Scramble OpenAPI document to the monorepo contracts directory';

    public function handle(): int
    {
        $path = $this->option('path') ?: dirname(base_path(), 2).DIRECTORY_SEPARATOR.'contracts'.DIRECTORY_SEPARATOR.'openapi.json';

        File::ensureDirectoryExists(dirname($path));

        $exitCode = $this->call('scramble:export', [
            '--path' => $path,
        ]);

        if ($exitCode !== self::SUCCESS) {
            return $exitCode;
        }

        $original = json_decode(File::get($path), flags: JSON_THROW_ON_ERROR);
        $document = json_decode(File::get($path), true, flags: JSON_THROW_ON_ERROR);
        $this->normalizeBookingSchemas($document);
        File::put($path, json_encode($this->preserveEmptyObjects($document, $original), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR).PHP_EOL);

        $this->components->info("OpenAPI contract exported to {$path}");

        return self::SUCCESS;
    }

    /** Scramble cannot infer encrypted JSON snapshots or dynamically accumulated pricing arrays. */
    private function normalizeBookingSchemas(array &$document): void
    {
        $schemas = &$document['components']['schemas'];
        $money = ['type' => 'string', 'pattern' => '^\\d+\\.\\d{2}$'];
        $quote = &$document['paths']['/stores/{store}/booking-quote']['post']['responses']['200']['content']['application/json']['schema']['properties']['data']['properties'];
        $quote['service_fee_payment_method'] = ['$ref' => '#/components/schemas/PaymentMethod'];
        $quote['unavailable_reasons'] = ['type' => 'array', 'items' => ['type' => 'string']];
        $parcel = $schemas['BookingResource']['properties']['payment_breakdown']['properties']['parcels']['items'];
        unset($parcel['properties']['parcel_id']);
        $parcel['required'] = array_values(array_diff($parcel['required'] ?? [], ['parcel_id']));
        $parcel['properties']['parcel_index'] = ['type' => 'integer'];
        foreach (['cod_amount', 'digital_cod_amount', 'cash_cod_amount', 'cod_conversion_rate', 'cod_conversion_fee', 'digital_expected_total', 'cash_expected_total', 'total_expected_amount'] as $field) {
            $parcel['properties'][$field] = $money;
        }
        $quote['payment_breakdown']['properties']['cod']['properties']['parcels'] = ['type' => 'array', 'items' => $parcel];
        $totals = [];
        foreach (['cod_amount', 'digital_cod_amount', 'cash_cod_amount', 'cod_conversion_fee', 'digital_expected_total', 'cash_expected_total', 'total_expected_amount'] as $field) {
            $totals[$field] = $money;
        }
        $quote['payment_breakdown']['properties']['cod']['properties']['totals'] = ['type' => 'object', 'properties' => $totals, 'required' => array_keys($totals)];
        foreach (['cod_amount', 'cod_conversion_fee'] as $field) {
            $quote['payment_breakdown']['properties']['totals']['properties'][$field] = $money;
        }
        $schemas['BookingResource']['properties']['submitted_pricing_snapshot'] = [...$quote['payment_breakdown'], 'nullable' => true];
        $schemas['BookingResource']['properties']['submitted_pricing_snapshot']['properties']['deferred_reimbursement_estimates'] = $quote['deferred_reimbursement_estimates'];
        foreach (['decision_reason', 'cancellation_reason'] as $field) {
            $schemas['BookingResource']['properties'][$field] = ['type' => 'string', 'nullable' => true];
        }
        $schemas['BookingResource']['properties']['payment_breakdown']['properties']['parcels']['items']['properties']['parcel_index'] = ['type' => 'integer'];
        foreach (['digital_prefunding_enabled', 'mixed_funding_enabled'] as $field) {
            $schemas['PublicStoreResource']['properties']['cod_options']['properties'][$field] = ['type' => 'boolean'];
        }
        foreach (['CreateBookingRequest', 'BookingQuoteRequest', 'SubmitPaymentReferenceRequest'] as $name) {
            $this->decimalRequestSchemas($schemas[$name]);
        }
    }

    private function decimalRequestSchemas(array &$schema): void
    {
        foreach ($schema['properties'] ?? [] as $name => &$unused) {
            if (in_array($name, ['cod_amount', 'digital_cod_amount', 'cash_cod_amount', 'submitted_amount', 'amount'], true)) {
                $schema['properties'][$name] = ['anyOf' => [
                    ['type' => 'string', 'pattern' => '^\\d+(\\.\\d{1,2})?$'],
                    $schema['properties'][$name],
                ]];
            } else {
                $this->decimalRequestSchemas($schema['properties'][$name]);
            }
        }
        if (isset($schema['items'])) {
            $this->decimalRequestSchemas($schema['items']);
        }
    }

    private function preserveEmptyObjects(mixed $value, mixed $original): mixed
    {
        if (! is_array($value)) {
            return $value;
        }
        if ($value === [] && $original instanceof \stdClass) {
            return new \stdClass;
        }
        foreach ($value as $key => $child) {
            $previous = is_array($original) ? ($original[$key] ?? null) : ($original->{$key} ?? null);
            $value[$key] = $this->preserveEmptyObjects($child, $previous);
        }

        return $value;
    }
}
