<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** An administrator's note on one finding, printed under it in the report. */
class AdminReportFindingNoteResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $text = fn (mixed $v): ?string => is_string($v) && $v !== '' ? $v : null;

        return [
            'finding' => (string) $this->resource['finding'],
            'headline' => $text($this->resource['headline'] ?? null),
            'why' => $text($this->resource['why'] ?? null),
            'recommendation' => $text($this->resource['recommendation'] ?? null),
        ];
    }
}
