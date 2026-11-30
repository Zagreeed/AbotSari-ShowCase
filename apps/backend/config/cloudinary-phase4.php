<?php

return [
    'attestations' => [
        'staging_test' => env('ABOTSARI_CLOUDINARY_STAGING_TEST'),
        'confirmed' => env('ABOTSARI_PHASE4_STAGING_CONFIRMED'),
    ],
    'run_uuid' => env('ABOTSARI_PHASE4_RUN_UUID'),
    'database' => [
        'connection' => env('DB_CONNECTION'),
        'path' => env('DB_DATABASE'),
    ],
    'local_root' => env('ABOTSARI_PHASE4_LOCAL_ROOT'),
    'fixtures' => [
        'image_v1' => env('ABOTSARI_PHASE4_IMAGE_V1'),
        'image_v2' => env('ABOTSARI_PHASE4_IMAGE_V2'),
    ],
    'folder' => env('CLOUDINARY_FOLDER'),
    'credentials' => [
        'cloud_name' => env('CLOUDINARY_CLOUD_NAME'),
        'api_key' => env('CLOUDINARY_API_KEY'),
        'api_secret' => env('CLOUDINARY_API_SECRET'),
        'legacy_url' => env('CLOUDINARY_URL'),
    ],
    'timeouts' => [
        'connect' => (int) env('CLOUDINARY_CONNECT_TIMEOUT', 3),
        'request' => (int) env('CLOUDINARY_REQUEST_TIMEOUT', 15),
    ],
    'default_private_files_driver' => env('PRIVATE_FILES_DISK', 'local'),
];
