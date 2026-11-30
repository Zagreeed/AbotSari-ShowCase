<?php

namespace App\Enums;

/** A report is edited as a draft, then built into a PDF in the background; a failed build keeps the draft's settings. */
enum ReportStatus: string
{
    case Draft = 'draft';
    case Building = 'building';
    case Ready = 'ready';
    case Failed = 'failed';
}
