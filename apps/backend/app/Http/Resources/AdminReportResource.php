<?php

namespace App\Http\Resources;

use App\Data\ReportDefinition;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Http\Resources\MissingValue;

/**
 * A report: a draft, one being built (`progress`), a ready PDF (`pages`, `size_bytes`), or one
 * that failed (`error`; its settings are kept). `period` is set once the build starts.
 */
class AdminReportResource extends JsonResource
{
    /**
     * @return array{
     *     id: int,
     *     title: string,
     *     template: string,
     *     status: string,
     *     step: int,
     *     progress: array{done: int, total: int, label: string|null}|null,
     *     period: array{from: string, to: string}|null,
     *     pages: int|null,
     *     size_bytes: int|null,
     *     error: string|null,
     *     summary: string|null,
     *     scheduled: bool,
     *     author: array{id: int, name: string}|null|MissingValue,
     *     generated_at: string|null,
     *     created_at: string|null,
     *     updated_at: string|null
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'title' => $this->title,
            'template' => $this->template,
            'status' => $this->status->value,
            'step' => (int) $this->step,
            'definition' => self::definition(ReportDefinition::fromArray($this->definition)->toArray()),
            'progress' => $this->progress === null ? null : ['done' => (int) ($this->progress['done'] ?? 0), 'total' => (int) ($this->progress['total'] ?? 0), 'label' => $this->progress['label'] ?? null],
            'period' => $this->period_from && $this->period_to ? ['from' => $this->period_from->toDateString(), 'to' => $this->period_to->toDateString()] : null,
            'pages' => $this->pages === null ? null : (int) $this->pages,
            'size_bytes' => $this->relationLoaded('file') && $this->file ? (int) $this->file->size_bytes : null,
            'error' => $this->error,
            /** Plain text to paste into a message: the headline figures and findings, as built. */
            'summary' => $this->summary,
            'scheduled' => $this->schedule_id !== null,
            'author' => $this->whenLoaded('author', fn (): ?array => $this->author ? ['id' => (int) $this->author->id, 'name' => $this->author->name] : null),
            'generated_at' => $this->generated_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }

    /** The settings written out field by field, so the contract carries their exact shape. */
    public static function definition(array $d): array
    {
        $text = fn (mixed $v): ?string => is_string($v) && $v !== '' ? $v : null;

        return [
            'period' => ['preset' => (string) $d['period']['preset'], 'from' => $text($d['period']['from']), 'to' => $text($d['period']['to'])],
            'compare' => (bool) $d['compare'],
            'area' => $d['area'] === null ? null : ['level' => (string) $d['area']['level'], 'code' => (string) $d['area']['code']],
            'audience' => (string) $d['audience'],
            'show_store_names' => (bool) $d['show_store_names'],
            'confidential' => (bool) $d['confidential'],
            'sections' => AdminReportSectionResource::collection($d['sections']),
        ];
    }
}
