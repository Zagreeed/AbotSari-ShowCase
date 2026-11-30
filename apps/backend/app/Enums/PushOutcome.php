<?php

namespace App\Enums;

enum PushOutcome: string
{
    case Sent = 'sent';
    case Suppressed = 'suppressed';
    case InvalidDevice = 'invalid_device';
    case Retryable = 'retryable';
    case Terminal = 'terminal';
    case Deferred = 'deferred';
}
