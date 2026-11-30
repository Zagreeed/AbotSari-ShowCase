<?php

use Illuminate\Support\Facades\File;

it('exports the OpenAPI contract to a requested path', function () {
    $path = storage_path('framework/testing/abot-sari-openapi.json');

    File::delete($path);

    try {
        $this->artisan('contract:export', ['--path' => $path])
            ->assertSuccessful();

        expect($path)->toBeFile();

        $document = json_decode(File::get($path), true, flags: JSON_THROW_ON_ERROR);
        $operationMethods = array_flip(['get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'trace']);
        $operationCount = collect($document['paths'])
            ->sum(fn (array $path): int => count(array_intersect_key($path, $operationMethods)));

        expect($document)
            ->toHaveKey('openapi')
            ->toHaveKey('paths./me.get')
            ->toHaveKey('components.securitySchemes');
        expect($operationCount)->toBe(209)
            ->and($document['paths'])->toHaveCount(187)
            ->and($document['paths'])->toHaveKeys(['/admin/reports', '/admin/reports/catalogue', '/admin/reports/{report}/preview', '/admin/reports/{report}/generate', '/admin/reports/{report}/pdf', '/admin/report-schedules/recipients', '/admin/report-pins/{pin}'])
            ->and($document['paths'])->toHaveKey('/store-owner/bookings/{booking}/claim-fee')
            ->and($document['paths'])->toHaveKeys([
                '/admin/stores/counts', '/admin/stores/cities', '/admin/stores/export', '/admin/stores/{store}/analytics',
                '/admin/stores/{store}/analytics/export', '/admin/stores/{store}/credit-ledger', '/admin/stores/{store}/credit-adjustments',
                '/admin/accounts/counts', '/admin/accounts/export',
                '/admin/analytics/areas', '/admin/analytics/space', '/admin/analytics/ratings', '/admin/analytics/findings',
                '/admin/analytics/places', '/admin/analytics/export', '/admin/bookings/export', '/admin/transactions/export',
                '/admin/ratings/export', '/admin/credit-purchases/export',
            ])
            ->and($document['paths']['/admin/accounts/{account}/deactivate']['post']['responses']['409']['content']['application/json']['schema']['properties']['errors']['properties'])
            ->toHaveKey('reasons')
            ->and($document['components']['schemas'])->toHaveCount(123);

        expect($document['paths'])->not->toHaveKeys(['/user', '/auth/register', '/me/devices'])
            ->and($document['paths']['/me'])->not->toHaveKey('delete')
            ->and($document['components']['schemas']['DeviceResource']['type'])->toBe('object')
            ->and($document['components']['schemas']['BookingResource']['properties']['store_id']['type'])->toBe('integer')
            ->and($document['components']['schemas']['ParcelResource']['properties']['is_cod']['type'])->toBe('boolean')
            ->and($document['components']['schemas']['UserResource']['properties']['is_active']['type'])->toBe('boolean')
            ->and($document['paths'])->toHaveKey('/stores/{store}/photo')
            ->and($document['components']['schemas']['PublicStoreResource']['properties']['has_photo']['type'])->toBe('boolean')
            ->and($document['components']['schemas']['PublicStoreResource']['properties']['booking_types']['items']['type'])->toBe('string')
            ->and($document['components']['schemas']['StoreOwnerStoreResource']['properties']['has_photo']['type'])->toBe('boolean')
            ->and($document['paths'])->toHaveKeys(['/store-owner/store/photo', '/store-owner/credit-purchases/{purchase}', '/store-owner/credit-purchases/{purchase}/cancel'])
            ->and($document['paths'])->not->toHaveKeys(['/credit-payees', '/store-owner/credit-purchases/{purchase}/proof'])
            ->and($document['paths'])->toHaveKeys(['/admin/credit-purchases/{purchase}/confirm', '/admin/credit-purchases/{purchase}/reject'])
            ->and($document['paths'])->toHaveKeys(['/admin/analytics/money', '/admin/analytics/regions', '/admin/attention'])
            ->and($document['paths']['/admin/auth/login']['post']['responses'])->toHaveKey('429')
            ->and($document['paths']['/admin/analytics/overview']['get']['responses']['200']['content']['application/json']['schema']['properties']['data']['properties']['bookings']['type'])->toBe('integer')
            ->and($document['paths']['/store-owner/access-status']['get']['responses']['200']['content']['application/json']['schema']['properties']['data']['properties']['credit_checkout_test_mode']['type'])->toBe('boolean')
            ->and($document['paths']['/store-owner/access-status']['get']['responses']['200']['content']['application/json']['schema']['properties']['data']['properties']['available_credits']['type'])->toBe('integer')
            ->and($document['components']['schemas']['BookingResource']['properties']['open_payment_references']['items']['$ref'])->toBe('#/components/schemas/PaymentReferenceSummaryResource')
            ->and($document['components']['schemas']['BookingResource']['properties']['decision_requires_booking_qr']['type'])->toBe('boolean');

        expect($document['components']['schemas']['CreateBookingRequest']['properties'])
            ->toHaveKey('service_fee_payment_method')
            ->not->toHaveKey('payment_method');
        expect($document['components']['schemas']['CreateBookingRequest']['properties']['parcels']['items']['properties']['cod_funding']['properties'])
            ->toHaveKeys(['mode', 'digital_payment_provider', 'digital_cod_amount', 'cash_cod_amount']);
        expect($document['components']['schemas']['ParcelResource']['properties'])
            ->toHaveKeys(['cod_funding_mode', 'digital_payment_provider', 'digital_cod_amount', 'cash_cod_amount', 'cod_conversion_rate', 'cod_conversion_fee', 'courier_settlement']);
        expect($document['components']['schemas']['BookingResource']['properties'])
            ->toHaveKeys([
                'service_fee_payment_method',
                'payment_breakdown',
                'payment_receiver_instructions',
                'payment_due_at',
                'payment_correction_due_at',
                'payment_review_paused_at',
                'payment_review_state',
                'payment_obligations',
                'payment_adjustments',
                'payment_disputes',
            ])
            ->not->toHaveKey('payment_method');
        expect($document['components']['schemas']['PaymentReceiverInstructionsResource']['properties'])
            ->toHaveKeys(['provider', 'account_identifier', 'masked_identifier', 'payment_instructions', 'has_private_qr'])
            ->not->toHaveKey('private_qr_file_id');
        expect($document['components']['schemas']['PaymentObligationResource']['properties'])
            ->toHaveKeys(['id', 'parcel_id', 'payment_adjustment_id', 'courier_settlement_id', 'type', 'direction', 'due_stage', 'payment_method', 'amount', 'currency', 'allocated_amount', 'outstanding_amount', 'is_satisfied'])
            ->not->toHaveKey('source_key');
        expect($document['components']['schemas']['PaymentDisputeResource']['properties'])->toHaveKey('courier_settlement_id');
        expect($document['components']['schemas']['ClaimVerificationResource']['properties'])->toHaveKey('release_eligibility');
        expect($document['components']['schemas']['CourierSettlementResource']['properties'])
            ->toHaveKeys(['id', 'parcel_id', 'status', 'funding_source', 'expected_cod_amount', 'actual_cod_amount', 'effective_cod_amount', 'currency', 'approved_adjustment_id', 'allowed_actions', 'events'])
            ->not->toHaveKeys(['private_file_id', 'path', 'disk']);
        expect($document['components']['schemas']['SubmitPaymentReferenceRequest']['properties'])
            ->toHaveKeys(['payment_method', 'submitted_amount', 'allocations'])
            ->not->toHaveKeys(['amount', 'currency', 'exchange_rate', 'calculated_total']);
        expect($document['components']['schemas']['PaymentReferenceResource']['properties'])
            ->toHaveKeys(['expected_amount', 'submitted_amount', 'variance_amount', 'variance_classification', 'proposed_allocations', 'confirmed_allocations', 'related_adjustments'])
            ->not->toHaveKeys(['disk', 'path', 'metadata', 'asset_id', 'url']);
        expect($document['components']['schemas']['DeferredCodResource']['properties']['reimbursement_breakdown'])
            ->toBe(['$ref' => '#/components/schemas/DeferredCodReimbursementBreakdownResource']);
        expect($document['components']['schemas']['DeferredCodReimbursementBreakdownResource']['properties'])
            ->toHaveKeys(['currency', 'principal_amount', 'conversion_rate', 'options', 'selected_method', 'selected_total_due', 'allocated_amount', 'outstanding_amount', 'is_satisfied']);
        expect($document['components']['schemas']['DeferredCodReimbursementBreakdownResource']['properties']['options'])
            ->toMatchArray(['type' => 'array', 'items' => ['$ref' => '#/components/schemas/DeferredCodReimbursementOptionResource']]);
        expect($document['components']['schemas']['DeferredCodReimbursementBreakdownResource']['properties']['is_satisfied']['type'])->toBe('boolean');
        expect($document['components']['schemas']['ConfirmReimbursementRequest']['properties'])
            ->not->toHaveKeys(['amount', 'submitted_amount', 'conversion_rate', 'conversion_fee', 'total_due', 'allocations']);
        expect($document['components']['schemas']['ReimbursementReferenceRequest']['properties'])
            ->not->toHaveKeys(['amount', 'submitted_amount', 'conversion_rate', 'conversion_fee', 'total_due', 'allocations']);
        expect($document['components']['schemas']['PaymentTransition']['enum'])->toBe(['activation', 'receipt', 'refund', 'release'])
            ->and($document['components']['schemas']['DisputeResolutionDisposition']['enum'])->toBe(['approve_adjustment', 'cancel_adjustment', 'resolve_only'])
            ->and($document['components']['schemas']['ResolvePaymentDisputeRequest']['properties'])->not->toHaveKey('Idempotency-Key');

        expect($document['paths'])
            ->toHaveKeys([
                '/bookings/{booking}/cancel',
                '/bookings/{booking}/timeline',
                '/bookings/{booking}/parcels',
                '/bookings/{booking}/parcels/{parcel}/deferred-cod',
                '/bookings/{booking}/parcels/{parcel}/courier-settlement',
                '/bookings/{booking}/parcels/{parcel}/claim-qr',
                '/notifications',
                '/store-owner/bookings',
                '/store-owner/booking-acceptances',
                '/store-owner/bookings/{booking}/cash-confirmations',
                '/store-owner/bookings/{booking}/refunds',
                '/store-owner/bookings/{booking}/parcels/{parcel}/adjustments',
                '/bookings/{booking}/adjustments/{adjustment}/approve',
                '/bookings/{booking}/adjustments/{adjustment}/evidence/{evidence}',
                '/bookings/{booking}/payment-disputes',
                '/bookings/{booking}/payment-disputes/{dispute}/evidence',
                '/bookings/{booking}/payment-disputes/{dispute}/evidence/{evidence}',
                '/store-owner/bookings/{booking}/payment-disputes',
                '/store-owner/bookings/{booking}/adjustments/{adjustment}/evidence/{evidence}',
                '/store-owner/bookings/{booking}/payment-disputes/{dispute}/evidence',
                '/store-owner/bookings/{booking}/payment-disputes/{dispute}/evidence/{evidence}',
                '/admin/payment-disputes/{dispute}/resolve',
                '/admin/payment-disputes/{dispute}/evidence/{evidence}',
                '/admin/payment-adjustments/{adjustment}/evidence/{evidence}',
                '/store-owner/bookings/{booking}/parcels/{parcel}/receive',
                '/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement',
                '/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/payment',
                '/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/refusal',
                '/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/reversal',
                '/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/recovery',
                '/courier-settlements/{settlement}/events/{event}/evidence',
                '/admin/courier-settlements/{settlement}/events/{event}/evidence',
                '/store-owner/claim-verifications',
                '/store-owner/claim-verifications/{verification}/complete',
                '/store-owner/store-application',
                '/store-owner/store-application/documents',
                '/store-owner/store-application/documents/{document}',
                '/store-owner/store-application/submit',
                '/store-owner/store-application/withdraw',
                '/stores',
                '/stores/{store}',
                '/stores/{store}/availability',
                '/stores/{store}/ratings',
                '/stores/{store}/booking-quote',
                '/auth/shoppers/register',
                '/auth/store-owners/register',
                '/auth/logout-all',
                '/auth/forgot-password',
                '/auth/reset-password',
                '/auth/verify-contact',
                '/auth/resend-verification',
                '/me/deactivate',
                '/devices',
                '/devices/{device}',
                '/health',
                '/readiness',
                '/bookings/{booking}/payment-references',
                '/bookings/{booking}/payment-obligations',
                '/bookings/{booking}/booking-qr',
                '/bookings/{booking}/rating',
                '/transactions',
                '/transactions/{booking}',
                '/credit-plans',
                '/store-owner/store',
                '/store-owner/store/settings',
                '/store-owner/store/availability',
                '/store-owner/dashboard/summary',
                '/store-owner/payment-references',
                '/store-owner/parcels',
                '/store-owner/credit-purchases',
                '/store-owner/credit-ledger',
                '/store-owner/transactions',
                '/store-owner/earnings',
                '/store-owner/ratings',
                '/store-owner/deferred-cod',
                '/store-owner/bookings/{booking}/parcels/{parcel}/deferred-cod',
                '/store-owner/bookings/{booking}/parcels/{parcel}/deferred-cod/mark-defaulted',
                '/admin/auth/login',
                '/admin/auth/verify-otp',
                '/admin/auth/logout',
                '/admin/me',
                '/admin/store-applications',
                '/admin/store-applications/{application}',
                '/admin/stores',
                '/admin/credit-purchases',
                '/admin/plans',
                '/admin/accounts',
                '/admin/audit-logs',
                '/admin/system-activity',
                '/admin/bookings',
                '/admin/transactions',
                '/admin/ratings',
                '/admin/analytics/overview',
                '/admin/analytics/bookings',
                '/admin/analytics/stores',
                '/admin/alerts',
            ]);

        $creation = $document['paths']['/bookings']['post'];
        expect($creation['parameters'][0]['name'])->toBe('Idempotency-Key')
            ->and($creation['parameters'][0]['in'])->toBe('header')
            ->and($creation['parameters'][0]['required'])->toBeTrue()
            ->and($document['components']['schemas']['CreateBookingRequest']['properties'])->not->toHaveKey('client_request_id')
            ->and($document['components']['schemas']['CreateBookingRequest']['properties'])->not->toHaveKey('Idempotency-Key')
            ->and($document['components']['schemas']['CreateBookingRequest']['properties'])->toHaveKey('parcels')
            ->and($document['components']['schemas']['CreateBookingRequest']['properties'])->not->toHaveKey('parcel');

        foreach (['/store-owner/store-application', '/store-owner/store-application/documents', '/store-owner/store-application/submit', '/store-owner/store-application/withdraw'] as $path) {
            $parameter = collect($document['paths'][$path]['post']['parameters'])->firstWhere('name', 'Idempotency-Key');
            expect($parameter)->not->toBeNull()
                ->and($parameter['in'])->toBe('header')
                ->and($parameter['required'])->toBeTrue();
        }

        $storeDocumentUpload = $document['components']['schemas']['StoreDocumentRequest'];
        expect($storeDocumentUpload['required'])->toContain('document')
            ->and($storeDocumentUpload['properties']['document']['type'])->toBe('string')
            ->and($storeDocumentUpload['properties']['document']['format'])->toBe('binary')
            ->and($storeDocumentUpload['properties']['document']['description'])
            ->toContain('JPG/JPEG', 'image/jpeg', 'PNG', 'image/png', 'WebP', 'image/webp', '5 MiB', '5,242,880 bytes');

        foreach ([
            '/bookings/{booking}/payment-references',
            '/store-owner/bookings/{booking}/cash-confirmations',
            '/store-owner/bookings/{booking}/refunds',
            '/store-owner/bookings/{booking}/parcels/{parcel}/adjustments',
            '/bookings/{booking}/adjustments/{adjustment}/approve',
            '/bookings/{booking}/payment-disputes',
            '/store-owner/bookings/{booking}/payment-disputes',
            '/admin/payment-disputes/{dispute}/resolve',
            '/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/payment',
            '/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/refusal',
            '/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/reversal',
            '/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/recovery',
        ] as $path) {
            $parameter = collect($document['paths'][$path]['post']['parameters'])->firstWhere('name', 'Idempotency-Key');
            expect($parameter)->not->toBeNull()
                ->and($parameter['in'])->toBe('header')
                ->and($parameter['required'])->toBeTrue();
        }

        $adminPlanCreationKey = collect($document['paths']['/admin/plans']['post']['parameters'])->firstWhere('name', 'Idempotency-Key');
        expect($adminPlanCreationKey)->not->toBeNull()
            ->and($adminPlanCreationKey['in'])->toBe('header')
            ->and($adminPlanCreationKey['required'])->toBeTrue()
            ->and($document['components']['schemas']['CreateCreditPlanRequest']['properties'])->not->toHaveKey('Idempotency-Key');

        expect($document['components']['schemas']['PublicRatingResource']['properties']['comment']['type'])
            ->toContain('string', 'null')
            ->and($document['components']['schemas']['PublicStoreResource']['properties']['distance_km']['type'])->toContain('number', 'null')
            ->and($document['components']['schemas']['PublicStoreResource']['properties']['unavailable_reasons']['type'])->toBe('array')
            ->and($document['components']['schemas']['PublicStoreResource']['properties']['unavailable_reasons']['items']['type'])->toBe('string')
            ->and($document['components']['schemas']['StoreAvailabilityResource']['properties']['unavailable_reasons']['type'])->toBe('array')
            ->and($document['components']['schemas']['StoreAvailabilityResource']['properties']['unavailable_reasons']['items']['type'])->toBe('string');

        expect($document['components']['schemas']['RegisterRequest']['properties'])->not->toHaveKey('role')
            ->and($document['components']['schemas']['RegisterRequest']['description'])->toContain('Clients must omit role')
            ->and($document['components']['schemas']['AdminAuditLogResource']['properties']['subject_type']['type'])->toContain('string', 'null')
            ->and($document['paths']['/readiness']['get']['responses']['200']['content']['application/json']['schema']['properties'])
            ->toHaveKeys(['status'])
            ->and($document['paths']['/readiness']['get']['responses']['503']['content']['application/json']['schema']['properties'])
            ->toHaveKeys(['status']);
        $deviceConflict = $document['paths']['/devices']['post']['responses']['409']['content']['application/json']['schema'];
        expect($deviceConflict['type'])->toBe('object')
            ->and($deviceConflict['properties']['message']['type'])->toBe('string')
            ->and($deviceConflict['properties']['errors']['type'])->toBe('object')
            ->and($deviceConflict['properties']['errors']['properties']['domain'])
            ->toMatchArray(['type' => 'array', 'items' => ['type' => 'string']]);

        $quote = $document['paths']['/stores/{store}/booking-quote']['post']['responses']['200']['content']['application/json']['schema']['properties']['data']['properties'];
        // Per-parcel pricing: no covered parcel, and stores publish full small/medium fees.
        expect($document['components']['schemas']['BookingResource']['properties']['fee_breakdown']['properties'])->not->toHaveKey('covered_parcel_index')
            ->and($quote)->not->toHaveKey('covered_parcel_index')
            ->and($quote['line_items']['items']['properties'])->not->toHaveKeys(['fee_component', 'is_base_fee'])
            ->and($document['components']['schemas']['PublicStoreResource']['properties'])->toHaveKeys(['small_parcel_fee', 'medium_parcel_fee'])
            ->and($document['components']['schemas']['PublicStoreResource']['properties'])->not->toHaveKeys(['service_fee', 'additional_small_parcel_fee', 'additional_medium_parcel_fee'])
            ->and($document['paths'])->toHaveKeys(['/pricing-policy', '/admin/pricing-policy', '/admin/pricing-policy/versions', '/admin/pricing-policy/preview'])
            ->and($document['paths']['/admin/pricing-policy'])->toHaveKeys(['get', 'post'])
            // Policy ranges are runtime values, so the settings contract states only the hard limits.
            ->and($document['components']['schemas']['UpdateStoreSettingsRequest']['properties']['small_parcel_fee']['maximum'])->toEqual(200)
            ->and($document['components']['schemas']['UpdateStoreSettingsRequest']['properties']['cod_conversion_rate']['maximum'])->toEqual(10)
            ->and($quote['capacity']['properties']['available']['type'])->toBe('integer')
            ->and($quote['credits']['properties']['available']['type'])->toBe('integer')
            ->and($document['components']['schemas']['TransactionResource']['properties']['parcel_summary']['properties']['total']['type'])->toBe('integer')
            ->and($document['components']['schemas']['TransactionResource']['properties']['parcel_summary']['properties']['received']['type'])->toBe('integer')
            ->and($document['components']['schemas']['TransactionResource']['properties']['parcel_summary']['properties']['claimed']['type'])->toBe('integer')
            ->and($document['components']['schemas']['TransactionResource']['properties']['parcel_summary']['properties']['expired']['type'])->toBe('integer')
            ->and($document['components']['schemas']['TransactionResource']['properties']['fee_breakdown']['properties']['line_items']['type'])->toBe('array')
            ->and($document['components']['schemas']['TransactionResource']['properties']['fee_breakdown']['properties']['line_items']['items']['properties']['parcel_id']['type'])->toBe('integer')
            ->and($document['components']['schemas']['TransactionResource']['properties']['fee_breakdown']['properties']['line_items']['items']['properties']['allocated_fee']['type'])->toBe('string');

        expect($document['paths']['/store-owner/bookings/{booking}/parcels/{parcel}/receipt-photo']['get']['responses']['200']['content'])
            ->toHaveKey('application/octet-stream');
        expect($document['paths']['/store-owner/store-application/documents/{document}']['get']['responses'])
            ->toHaveKey('404');
        expect($document['paths']['/admin/store-applications/{application}/documents/{document}']['get']['responses']['200']['content']['application/octet-stream']['schema']['format'])
            ->toBe('binary');
        foreach ([
            '/bookings/{booking}/adjustments/{adjustment}/evidence/{evidence}',
            '/store-owner/bookings/{booking}/adjustments/{adjustment}/evidence/{evidence}',
            '/admin/payment-adjustments/{adjustment}/evidence/{evidence}',
            '/bookings/{booking}/payment-disputes/{dispute}/evidence/{evidence}',
            '/store-owner/bookings/{booking}/payment-disputes/{dispute}/evidence/{evidence}',
            '/admin/payment-disputes/{dispute}/evidence/{evidence}',
        ] as $path) {
            expect($document['paths'][$path]['get']['responses']['200']['content'])->toHaveKey('application/octet-stream');
        }
        foreach ([
            '/bookings/{booking}/payment-references',
            '/bookings/{booking}/payment-disputes',
            '/bookings/{booking}/payment-disputes/{dispute}/evidence',
            '/bookings/{booking}/parcels/{parcel}/deferred-cod/reimbursement-reference',
            '/store-owner/credit-purchases',
            '/store-owner/bookings/{booking}/parcels/{parcel}/receipt-photo',
            '/store-owner/store-application/documents',
            '/store-owner/bookings/{booking}/refunds',
            '/store-owner/bookings/{booking}/parcels/{parcel}/adjustments',
            '/store-owner/bookings/{booking}/payment-disputes',
            '/store-owner/bookings/{booking}/payment-disputes/{dispute}/evidence',
            '/store-owner/bookings/{booking}/parcels/{parcel}/receive',
            '/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/payment',
            '/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/refusal',
            '/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/reversal',
            '/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/recovery',
        ] as $path) {
            expect($document['paths'][$path]['post']['responses'])->toHaveKeys(['429', '503']);
        }
        foreach ([
            '/store-owner/bookings/{booking}/parcels/{parcel}/receipt-photo',
            '/store-owner/store-application/documents/{document}',
            '/admin/store-applications/{application}/documents/{document}',
            '/bookings/{booking}/payment-references/{paymentReference}/proof',
            '/store-owner/payment-references/{paymentReference}/proof',
            '/bookings/{booking}/adjustments/{adjustment}/evidence/{evidence}',
            '/store-owner/bookings/{booking}/adjustments/{adjustment}/evidence/{evidence}',
            '/admin/payment-adjustments/{adjustment}/evidence/{evidence}',
            '/bookings/{booking}/payment-disputes/{dispute}/evidence/{evidence}',
            '/store-owner/bookings/{booking}/payment-disputes/{dispute}/evidence/{evidence}',
            '/admin/payment-disputes/{dispute}/evidence/{evidence}',
            '/courier-settlements/{settlement}/events/{event}/evidence',
            '/admin/courier-settlements/{settlement}/events/{event}/evidence',
        ] as $path) {
            expect($document['paths'][$path]['get']['responses'])->toHaveKey('503');
        }
        expect($document['security'])->not->toBeEmpty()
            ->and($document['paths']['/admin/auth/login']['post']['security'])->toBeEmpty()
            ->and($document['paths']['/admin/auth/verify-otp']['post']['security'])->toBeEmpty();
        foreach ($document['paths'] as $path => $operations) {
            if (! str_starts_with($path, '/admin/') || in_array($path, ['/admin/auth/login', '/admin/auth/verify-otp'], true)) {
                continue;
            }
            foreach (array_intersect_key($operations, array_flip(['get', 'post', 'patch', 'delete'])) as $operation) {
                if (array_key_exists('security', $operation)) {
                    expect($operation['security'])->not->toBeEmpty();
                }
            }
        }
    } finally {
        File::delete($path);
    }
});
