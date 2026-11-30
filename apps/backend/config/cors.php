<?php

/*
 * The API authenticates with bearer tokens only, so credentials stay off (KNOWN-PROBLEMS P3).
 * Retry-After is exposed so the cross-origin admin console can count down a 429.
 * ponytail: any origin may call the API until the admin console's host is known; narrow
 * allowed_origins to it at first deploy (apps/admin/KNOWN-PROBLEMS.md P5).
 */
return [
    'paths' => ['api/*'],
    'allowed_methods' => ['*'],
    // Production: the admin console's origin only, comma-separated if more (KNOWN-PROBLEMS P5).
    // Native mobile apps send no Origin, so this never affects them.
    'allowed_origins' => array_values(array_filter(array_map('trim', explode(',', (string) env('CORS_ALLOWED_ORIGINS', '*'))))),
    'allowed_origins_patterns' => [],
    'allowed_headers' => ['*'],
    'exposed_headers' => ['Retry-After'],
    'max_age' => 0,
    'supports_credentials' => false,
];
