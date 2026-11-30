<?php

namespace App\Enums;

/**
 * Who a report is written for. Partner and Investor reports never carry the audit extract; Investor
 * reports also leave out the store-by-store table and never show store names.
 */
enum ReportAudience: string
{
    case Internal = 'internal';
    case Partner = 'partner';
    case Investor = 'investor';

    public function label(): string
    {
        return match ($this) {
            self::Internal => 'Internal',
            self::Partner => 'Partners',
            self::Investor => 'Investors',
        };
    }
}
