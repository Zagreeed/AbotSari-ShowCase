<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** One section of a report's settings, from the normalised definition array. */
class AdminReportSectionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $s = $this->resource;
        $text = fn (mixed $v): ?string => is_string($v) && $v !== '' ? $v : null;
        $note = (array) ($s['note'] ?? []);

        return [
            'key' => (string) $s['key'],
            'on' => (bool) $s['on'],
            /** chart, table or both; null for sections with one fixed layout. */
            'format' => $text($s['format'] ?? null),
            'label' => $text($s['label'] ?? null),
            'note' => ($s['note'] ?? null) === null ? null : ['headline' => $text($note['headline'] ?? null), 'why' => $text($note['why'] ?? null), 'recommendation' => $text($note['recommendation'] ?? null)],
            /** Notes on single findings (findings section only). */
            'finding_notes' => AdminReportFindingNoteResource::collection($s['finding_notes'] ?? []),
            /** A pinned view's own filters, or null to use the report's. */
            'scope' => ($s['scope'] ?? null) === null ? null : [
                'level' => $text($s['scope']['level'] ?? null),
                'area' => $text($s['scope']['area'] ?? null),
                'store_status' => $text($s['scope']['store_status'] ?? null),
                'shopper_status' => $text($s['scope']['shopper_status'] ?? null),
                'types' => $text($s['scope']['types'] ?? null),
            ],
        ];
    }
}
