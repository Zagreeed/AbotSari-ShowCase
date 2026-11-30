<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// KNOWN-PROBLEMS P4: per-IP rate limits and the admin login code's IP binding need the real client.
beforeEach(function () {
    Route::get('/__client-ip', fn (Request $request) => ['ip' => $request->ip(), 'secure' => $request->isSecure()]);
});

it('takes the client IP from the configured proxy header, never from X-Forwarded-For', function () {
    config(['app.client_ip_header' => 'True-Client-IP']);

    $this->withServerVariables(['REMOTE_ADDR' => '10.21.157.68'])
        ->withHeaders([
            'True-Client-IP' => '99.61.165.29',
            'X-Forwarded-For' => '6.6.6.6, 104.22.17.40',
            'X-Forwarded-Proto' => 'https',
        ])
        ->getJson('/__client-ip')
        ->assertExactJson(['ip' => '99.61.165.29', 'secure' => true]);
});

it('ignores a spoofed X-Forwarded-For when the proxy header is missing or not an IP', function (?string $clientIp) {
    config(['app.client_ip_header' => 'True-Client-IP']);

    $this->withServerVariables(['REMOTE_ADDR' => '10.21.157.68'])
        ->withHeaders(array_filter(['True-Client-IP' => $clientIp, 'X-Forwarded-For' => '6.6.6.6']))
        ->getJson('/__client-ip')
        ->assertJsonPath('ip', '10.21.157.68');
})->with([null, 'not-an-ip']);

it('uses the connecting address when no proxy header is configured (AWS, local dev)', function () {
    config(['app.client_ip_header' => null]);

    $this->withServerVariables(['REMOTE_ADDR' => '192.168.1.20'])
        ->withHeaders(['True-Client-IP' => '99.61.165.29', 'X-Forwarded-For' => '6.6.6.6'])
        ->getJson('/__client-ip')
        ->assertJsonPath('ip', '192.168.1.20');
});

it('ignores a client-sent forwarded scheme when no proxy is configured', function () {
    config(['app.client_ip_header' => null]);

    $this->withServerVariables(['REMOTE_ADDR' => '192.168.1.20'])
        ->withHeaders(['X-Forwarded-Proto' => 'https', 'X-Forwarded-Port' => '443'])
        ->getJson('/__client-ip')
        ->assertJsonPath('secure', false);
});
