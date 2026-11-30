<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** An Analytics chapter or finding pinned for reports, with its filters and note. */
class AdminReportPinResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $text = fn (mixed $v): ?string => is_string($v) && $v !== '' ? $v : null;
        $scope = (array) ($this->scope ?? []);
        $note = (array) ($this->note ?? []);

        return [
            'id' => (int) $this->id,
            'section' => (string) $this->section,
            'label' => (string) $this->label,
            'scope' => [
                'level' => $text($scope['level'] ?? null),
                'area' => $text($scope['area'] ?? null),
                'store_status' => $text($scope['store_status'] ?? null),
                'shopper_status' => $text($scope['shopper_status'] ?? null),
                'types' => $text($scope['types'] ?? null),
            ],
            /** For a pinned finding: which finding it is. */
            'finding' => $text($note['finding'] ?? null),
            'note' => $this->note === null ? null : ['headline' => $text($note['headline'] ?? null), 'why' => $text($note['why'] ?? null), 'recommendation' => $text($note['recommendation'] ?? null)],
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
