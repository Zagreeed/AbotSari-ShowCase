<?php

return [
    'terms_text' => 'I understand that this is a request. Capacity is reserved only after store acceptance. Final charges are shown before payment, and activation requires owner-confirmed payment. I will coordinate delivery with my courier. Deferred COD, if accepted, must be reimbursed later. I may cancel an eligible request; any refund requires owner settlement.',
    'terms_version' => env('BOOKING_TERMS_VERSION', 'v1'),
    'scheduled_horizon_days' => (int) env('BOOKING_SCHEDULED_HORIZON_DAYS', 30),
    'expected_window_max_days' => (int) env('BOOKING_EXPECTED_WINDOW_MAX_DAYS', 14),
    'on_demand_response_minutes' => (int) env('BOOKING_ON_DEMAND_RESPONSE_MINUTES', 10),
    'booking_qr_ttl_hours' => (int) env('BOOKING_QR_TTL_HOURS', 24),
    'payment_due_minutes' => (int) env('BOOKING_PAYMENT_DUE_MINUTES', 30),
    'payment_correction_minutes' => (int) env('BOOKING_PAYMENT_CORRECTION_MINUTES', 15),
    'on_demand_reservation_hours' => (int) env('BOOKING_ON_DEMAND_RESERVATION_HOURS', 2),
    'walk_in_reservation_hours' => (int) env('BOOKING_WALK_IN_RESERVATION_HOURS', 24),
    'pre_scheduled_reservation_hours' => (int) env('BOOKING_PRE_SCHEDULED_RESERVATION_HOURS', 24),
    'claim_ttl_minutes' => (int) env('BOOKING_CLAIM_TTL_MINUTES', 10),
    'claim_verification_ttl_minutes' => (int) env('BOOKING_CLAIM_VERIFICATION_TTL_MINUTES', 2),
    'claim_regenerations_per_hour' => (int) env('BOOKING_CLAIM_REGENERATIONS_PER_HOUR', 5),
];
