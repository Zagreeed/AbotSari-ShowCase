<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'fcm' => [
        'driver' => env('PUSH_DRIVER') ?: 'null',
        'endpoint' => env('FCM_ENDPOINT', 'https://fcm.googleapis.com'),
        'project_id' => env('FIREBASE_PROJECT_ID'),
        'credentials' => env('GOOGLE_APPLICATION_CREDENTIALS'),
        'connect_timeout' => (int) env('FCM_CONNECT_TIMEOUT', 3),
        'request_timeout' => (int) env('FCM_REQUEST_TIMEOUT', 10),
        'max_messages_per_minute' => (int) env('FCM_MAX_MESSAGES_PER_MINUTE', 100),
        'max_attempts' => (int) env('FCM_MAX_ATTEMPTS', 8),
        'retry_max_seconds' => (int) env('FCM_RETRY_MAX_SECONDS', 3600),
        'retry_window_minutes' => (int) env('FCM_RETRY_WINDOW_MINUTES', 60),
    ],

    // Hosted checkout for parcel-credit purchases. An sk_test_ key moves no real money.
    'paymongo' => [
        'secret_key' => env('PAYMONGO_SECRET_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
