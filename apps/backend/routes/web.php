<?php

use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Http\Request;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route;
use Illuminate\View\Middleware\ShareErrorsFromSession;

Route::get('/', function () {
    return view('welcome');
});

// The password reset email links here (AppServiceProvider). Mail clients only open https links,
// so this page hands the token to the app through its abotsari:// scheme.
Route::get('/reset-password', function (Request $request) {
    $token = $request->query('token');
    $email = $request->query('email');
    $actor = $request->query('actor');
    abort_unless(is_string($token) && $token !== '' && is_string($email) && filter_var($email, FILTER_VALIDATE_EMAIL), 404);

    return response()
        ->view('reset-password', ['link' => 'abotsari://reset-password?'.http_build_query([
            'token' => $token,
            'email' => $email,
            'actor' => in_array($actor, ['shopper', 'store-owner'], true) ? $actor : null,
        ]), 'logo' => base64_encode((string) file_get_contents(resource_path('reports/abotsari-mark.png')))])
        ->withHeaders([
            'Referrer-Policy' => 'no-referrer',
            'X-Robots-Tag' => 'noindex, nofollow',
            'Cache-Control' => 'no-store',
            'Content-Security-Policy' => "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
        ]);
})->middleware('throttle:30,1')->name('password.reset')
    // The page carries a credential: no session row, no cookies, nothing to post back.
    ->withoutMiddleware([StartSession::class, ShareErrorsFromSession::class, AddQueuedCookiesToResponse::class, EncryptCookies::class, PreventRequestForgery::class]);

// PayMongo's checkout returns here after paying or backing out (PayMongoCheckout). It only hands the
// purchase id back to the app, which then asks the API what actually happened.
Route::get('/credit-purchases/{purchase}/return', function (int $purchase) {
    return response()
        ->view('credit-return', ['link' => "abotsari://credits/purchases/{$purchase}"])
        ->withHeaders([
            'Referrer-Policy' => 'no-referrer',
            'X-Robots-Tag' => 'noindex, nofollow',
            'Cache-Control' => 'no-store',
            'Content-Security-Policy' => "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
        ]);
})->whereNumber('purchase')->middleware('throttle:30,1')->name('credit-purchases.return')
    ->withoutMiddleware([StartSession::class, ShareErrorsFromSession::class, AddQueuedCookiesToResponse::class, EncryptCookies::class, PreventRequestForgery::class]);
