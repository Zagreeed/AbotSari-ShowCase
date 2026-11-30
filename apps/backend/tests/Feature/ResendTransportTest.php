<?php

use GuzzleHttp\Handler\MockHandler;
use GuzzleHttp\HandlerStack;
use GuzzleHttp\Middleware;
use GuzzleHttp\Psr7\Response;
use Illuminate\Support\Facades\Mail;

it('sends through the configured Resend base URI without external traffic', function () {
    $history = [];
    $mock = new MockHandler([
        new Response(200, ['Content-Type' => 'application/json'], json_encode(['id' => 'provider-message-id'], JSON_THROW_ON_ERROR)),
    ]);
    $handler = HandlerStack::create($mock);
    $handler->push(Middleware::history($history));

    config()->set('mail.mailers.resend.key', 're_test_only');
    config()->set('mail.mailers.resend.base_uri', 'https://resend.test.invalid/custom-api');
    config()->set('mail.mailers.resend.client.handler', $handler);
    config()->set('mail.from.address', 'no-reply@intprog.me');
    Mail::purge('resend');

    $sent = Mail::mailer('resend')->raw('Offline Resend transport check.', function ($message): void {
        $message->to('recipient@example.test')->subject('Offline Resend transport check');
    });

    expect($sent)->not->toBeNull()
        ->and($history)->toHaveCount(1)
        ->and($history[0]['request']->getMethod())->toBe('POST')
        ->and((string) $history[0]['request']->getUri())->toBe('https://resend.test.invalid/custom-api/emails')
        ->and($mock)->toHaveCount(0);
});
