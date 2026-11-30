<?php

namespace App\Http\Resources;

use App\Data\ReportDefinition;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** A schedule: it repeats a report's settings, each run covering the period just ended, and mails its recipients a link. */
class AdminReportScheduleResource extends JsonResource
{
    /**
     * @return array{
     *     id: int,
     *     title: string,
     *     template: string,
     *     frequency: string,
     *     day: int,
     *     time: string,
     *     active: bool,
     *     audience: string,
     *     sections: int,
     *     recipients: list<array{id: int, name: string}>,
     *     last_run_at: string|null,
     *     next_run_at: string|null
     * }
     */
    public function toArray(Request $request): array
    {
        // ponytail: one names query per schedule; batch it in the controller if schedules ever number in the dozens.
        $names = User::query()->whereIn('id', (array) $this->recipients)->get()->mapWithKeys(fn (User $user): array => [$user->id => $user->name]);
        $definition = ReportDefinition::fromArray($this->definition);

        return [
            'id' => (int) $this->id,
            'title' => $this->title,
            'template' => $this->template,
            'frequency' => $this->frequency->value,
            'day' => (int) $this->day,
            'time' => $this->time,
            'active' => (bool) $this->active,
            'audience' => $definition->audience->value,
            'sections' => count($definition->included()),
            'recipients' => collect((array) $this->recipients)->filter(fn ($id) => $names->has($id))->map(fn ($id): array => ['id' => (int) $id, 'name' => (string) $names[$id]])->values()->all(),
            'last_run_at' => $this->last_run_at?->toIso8601String(),
            'next_run_at' => $this->next_run_at?->toIso8601String(),
        ];
    }
}
