<?php

namespace App\Services\Admin\Reports;

use App\Enums\ReportAudience;

/**
 * Every section a report can carry and the templates that start one. The console reads this from
 * the API, so the builder and the PDF never disagree about what exists. `orientation` is the page
 * the section prints on; `formats` lists the choices for Chart, Table or Both (empty: fixed layout).
 */
final class ReportCatalogue
{
    public const FORMATS = ['chart', 'table', 'both'];

    /**
     * @var array<string, array{title: string, summary: string, icon: string, orientation: 'portrait'|'landscape', formats: list<string>, audiences: list<string>, method: string|null}>
     */
    public const SECTIONS = [
        'cover' => ['title' => 'Cover', 'summary' => 'Title, period, prepared by', 'icon' => 'file-text', 'orientation' => 'portrait', 'formats' => [], 'audiences' => ['internal', 'partner', 'investor'], 'method' => null],
        'contents' => ['title' => 'Contents', 'summary' => 'Every section with its page', 'icon' => 'list-numbers', 'orientation' => 'portrait', 'formats' => [], 'audiences' => ['internal', 'partner', 'investor'], 'method' => null],
        'key_numbers' => ['title' => 'Key numbers', 'summary' => 'Bookings, shoppers, stores, credit sales, space, rating', 'icon' => 'squares-four', 'orientation' => 'portrait', 'formats' => [], 'audiences' => ['internal', 'partner', 'investor'], 'method' => 'Each number covers the report period and is compared with the same number of days just before it.'],
        'at_a_glance' => ['title' => 'At a glance', 'summary' => 'One wide page: eight figures with their daily lines and the booking mix', 'icon' => 'presentation-chart', 'orientation' => 'landscape', 'formats' => [], 'audiences' => ['internal', 'partner', 'investor'], 'method' => 'The small lines show each figure per day across the period.'],
        'findings' => ['title' => 'Findings and next steps', 'summary' => 'The biggest movements, with your notes', 'icon' => 'lightbulb', 'orientation' => 'portrait', 'formats' => [], 'audiences' => ['internal', 'partner', 'investor'], 'method' => 'Findings are rule-based: stores at 90% of their parcel space or more, On-Demand requests no store answered, areas where booking shoppers grew without a new store, the fastest-growing booking type, and stores low on credits.'],
        'period_compare' => ['title' => 'This period against the last', 'summary' => 'Every headline figure side by side, with the change', 'icon' => 'arrows-left-right', 'orientation' => 'landscape', 'formats' => [], 'audiences' => ['internal', 'partner', 'investor'], 'method' => 'The previous period is the same number of days just before the report period.'],
        'booking_demand' => ['title' => 'Booking demand', 'summary' => 'Bookings per day by type, against the previous period', 'icon' => 'package', 'orientation' => 'landscape', 'formats' => ['chart', 'table', 'both'], 'audiences' => ['internal', 'partner', 'investor'], 'method' => 'A booking counts on the Philippine day it was requested.'],
        'booking_heatmap' => ['title' => 'When shoppers book', 'summary' => 'Requests by weekday and hour of the day', 'icon' => 'grid-four', 'orientation' => 'landscape', 'formats' => [], 'audiences' => ['internal', 'partner', 'investor'], 'method' => 'Each cell counts the bookings requested in that hour, Philippine time, on that weekday across the period.'],
        'demand_calendar' => ['title' => 'Booking calendar', 'summary' => 'Every day of the period shaded by bookings, and each weekday by type', 'icon' => 'calendar-dots', 'orientation' => 'portrait', 'formats' => [], 'audiences' => ['internal', 'partner', 'investor'], 'method' => null],
        'booking_funnel' => ['title' => 'From request to pickup', 'summary' => 'Where bookings stopped: not answered, declined, unpaid, not picked up', 'icon' => 'funnel', 'orientation' => 'landscape', 'formats' => [], 'audiences' => ['internal', 'partner', 'investor'], 'method' => 'The funnel follows the bookings requested in the period to where they stand today.'],
        'booking_outcomes' => ['title' => 'Booking outcomes', 'summary' => 'Completed, declined, expired and cancelled', 'icon' => 'flag', 'orientation' => 'portrait', 'formats' => ['chart', 'table', 'both'], 'audiences' => ['internal', 'partner', 'investor'], 'method' => null],
        'network_growth' => ['title' => 'Network growth', 'summary' => 'New shoppers and stores, and applications by stage', 'icon' => 'chart-line-up', 'orientation' => 'portrait', 'formats' => ['chart', 'table', 'both'], 'audiences' => ['internal', 'partner', 'investor'], 'method' => 'A store joins on the day its application was approved; a shopper on the day the account was made.'],
        'parcel_space' => ['title' => 'Parcel space', 'summary' => 'Network space in use and the fullest stores', 'icon' => 'gauge', 'orientation' => 'portrait', 'formats' => ['chart', 'table', 'both'], 'audiences' => ['internal', 'partner', 'investor'], 'method' => 'Parcel space is read as it stands when the report is made: parcels held plus spaces reserved, against each listed store\'s maximum.'],
        'store_league' => ['title' => 'Every store', 'summary' => 'Store by store: bookings, completion, rating, space, credits', 'icon' => 'storefront', 'orientation' => 'landscape', 'formats' => [], 'audiences' => ['internal', 'partner'], 'method' => 'Completion is completed bookings out of bookings requested in the period. Credits left are credits not already set aside for a parcel.'],
        'area_map' => ['title' => 'By area', 'summary' => 'A map of the areas inside the scope, ranked', 'icon' => 'map-trifold', 'orientation' => 'landscape', 'formats' => ['chart', 'table', 'both'], 'audiences' => ['internal', 'partner', 'investor'], 'method' => 'Areas follow the PSGC boundaries (OCHA COD-AB, credited to NAMRIA and PSA). A store belongs to the area its map pin falls in. Shoppers by area are the shoppers who booked a store there.'],
        'service_quality' => ['title' => 'Service quality', 'summary' => 'Ratings by score and the stores with most low ratings', 'icon' => 'star', 'orientation' => 'portrait', 'formats' => ['chart', 'table', 'both'], 'audiences' => ['internal', 'partner', 'investor'], 'method' => 'The average counts visible ratings only. A low rating is 1 or 2 stars.'],
        'money_overview' => ['title' => 'Money', 'summary' => 'Credit sales, store fees, COD and Deferred COD, kept apart', 'icon' => 'coins', 'orientation' => 'portrait', 'formats' => [], 'audiences' => ['internal', 'partner', 'investor'], 'method' => 'The four kinds of money are never added together: credit sales are AbotSari\'s revenue, store fees are the stores\' income, COD passes through to couriers, and Deferred COD is owed to stores.'],
        'money_flows' => ['title' => 'Money by day', 'summary' => 'Credit sales, store fees and COD paid, each on its own scale', 'icon' => 'chart-bar', 'orientation' => 'landscape', 'formats' => [], 'audiences' => ['internal', 'partner', 'investor'], 'method' => 'Credit sales count on the day a purchase was confirmed, store fees on the day a paid booking was completed, COD on the day it was paid to the courier.'],
        'credit_sales' => ['title' => 'Credit sales by plan', 'summary' => 'Which credit plans stores bought, by day', 'icon' => 'cardholder', 'orientation' => 'landscape', 'formats' => ['chart', 'table', 'both'], 'audiences' => ['internal', 'partner', 'investor'], 'method' => null],
        'deferred_cod' => ['title' => 'Deferred COD', 'summary' => 'What shoppers still owe stores, and COD paid to couriers', 'icon' => 'hand-coins', 'orientation' => 'portrait', 'formats' => [], 'audiences' => ['internal', 'partner', 'investor'], 'method' => 'Deferred COD owed is the COD principal stores advanced and have not been repaid, as of the day the report is made.'],
        'audit_extract' => ['title' => 'Administrator actions', 'summary' => 'Every decision administrators made in the period', 'icon' => 'shield-check', 'orientation' => 'landscape', 'formats' => [], 'audiences' => ['internal'], 'method' => 'Taken from the audit log, including changes a rule refused.'],
        'methodology' => ['title' => 'How the numbers are worked out', 'summary' => 'Plain definitions for readers', 'icon' => 'info', 'orientation' => 'portrait', 'formats' => [], 'audiences' => ['internal', 'partner', 'investor'], 'method' => null],
    ];

    /** Sections that can be pinned from an Analytics chapter, keyed by chapter. */
    public const PINNABLE = ['key_numbers', 'findings', 'booking_demand', 'booking_heatmap', 'demand_calendar', 'booking_funnel', 'booking_outcomes', 'network_growth', 'parcel_space', 'store_league', 'area_map', 'service_quality', 'money_overview', 'money_flows', 'credit_sales', 'deferred_cod'];

    /**
     * @var array<string, array{name: string, for: string, icon: string, tone: string, audience: string, sections: list<string>}>
     */
    public const TEMPLATES = [
        'exec' => ['name' => 'Executive summary', 'for' => 'Partners, LGUs, investors', 'icon' => 'presentation-chart', 'tone' => 'o', 'audience' => 'partner', 'sections' => ['cover', 'key_numbers', 'at_a_glance', 'findings', 'network_growth', 'booking_demand', 'booking_outcomes', 'area_map', 'methodology']],
        'net' => ['name' => 'Store network report', 'for' => 'Area coordinators, operations', 'icon' => 'storefront', 'tone' => 't', 'audience' => 'internal', 'sections' => ['cover', 'contents', 'key_numbers', 'findings', 'parcel_space', 'store_league', 'area_map', 'booking_heatmap', 'booking_funnel', 'demand_calendar', 'service_quality', 'methodology']],
        'money' => ['name' => 'Money and credits', 'for' => 'Finance, auditors', 'icon' => 'coins', 'tone' => 'a', 'audience' => 'internal', 'sections' => ['cover', 'contents', 'money_overview', 'money_flows', 'credit_sales', 'deferred_cod', 'period_compare', 'audit_extract', 'methodology']],
        'blank' => ['name' => 'Blank report', 'for' => 'You pick every section', 'icon' => 'plus', 'tone' => 'n', 'audience' => 'internal', 'sections' => ['cover']],
    ];

    public static function allows(string $section, ReportAudience $audience): bool
    {
        return in_array($audience->value, self::SECTIONS[$section]['audiences'] ?? [], true);
    }

    /** The API shape: sections and templates as lists, in catalogue order. */
    public static function toArray(): array
    {
        return [
            'sections' => array_map(fn (string $key, array $section): array => ['key' => $key, ...$section, 'pinnable' => in_array($key, self::PINNABLE, true)], array_keys(self::SECTIONS), self::SECTIONS),
            'templates' => array_map(fn (string $key, array $template): array => ['key' => $key, ...$template, 'landscape_pages' => count(array_filter($template['sections'], fn (string $s): bool => self::SECTIONS[$s]['orientation'] === 'landscape'))], array_keys(self::TEMPLATES), self::TEMPLATES),
        ];
    }
}
