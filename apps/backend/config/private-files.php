<?php

return [
    'driver' => env('PRIVATE_FILES_DISK', 'local'),

    'cloudinary' => [
        'cloud_name' => env('CLOUDINARY_CLOUD_NAME'),
        'api_key' => env('CLOUDINARY_API_KEY'),
        'api_secret' => env('CLOUDINARY_API_SECRET'),
        'folder' => env('CLOUDINARY_FOLDER', 'abotsari/local'),
        'connect_timeout' => (int) env('CLOUDINARY_CONNECT_TIMEOUT', 3),
        'request_timeout' => (int) env('CLOUDINARY_REQUEST_TIMEOUT', 15),
        'attempts' => 3,
        // The free plan's raw-file limit. Only the nightly database backup gets near it: photos and
        // documents keep their own 5 MB checks (PrivateImageStorage, PrivateDocumentStorage).
        'maximum_bytes' => 10 * 1024 * 1024,
    ],
];
