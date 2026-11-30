<?php

namespace App\Enums;

enum DisputeResolutionDisposition: string
{
    case ApproveAdjustment = 'approve_adjustment';
    case CancelAdjustment = 'cancel_adjustment';
    case ResolveOnly = 'resolve_only';
}
