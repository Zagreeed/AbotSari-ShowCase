<?php

namespace App\Enums;

/** How often a scheduled report repeats; each run covers the previous full week, month or quarter. */
enum ReportFrequency: string
{
    case Weekly = 'weekly';
    case Monthly = 'monthly';
    case Quarterly = 'quarterly';
}
