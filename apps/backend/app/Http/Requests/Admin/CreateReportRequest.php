<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\Admin\Concerns\ValidatesReportDefinition;
use App\Services\Admin\Reports\ReportCatalogue;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * A new report draft from a template, from pinned Analytics views (`template=pinned` with `pin_ids`),
 * or from the Analytics view on screen (`view`: its sections, filters and dates).
 */
class CreateReportRequest extends AdminMutationRequest
{
    use ValidatesReportDefinition;

    public function rules(): array
    {
        return [
            ...parent::rules(),
            'title' => ['required', 'string', 'max:120'],
            'template' => ['required', Rule::in([...array_keys(ReportCatalogue::TEMPLATES), 'pinned', 'view'])],
            'pin_ids' => ['nullable', 'required_if:template,pinned', 'array', 'min:1', 'max:40'],
            'pin_ids.*' => ['integer'],
            'view' => ['nullable', 'required_if:template,view', 'array'],
            'view.sections' => ['required_with:view', 'array', 'min:1', 'max:20'],
            'view.sections.*' => [Rule::in(ReportCatalogue::PINNABLE)],
            'view.from' => ['required_with:view', 'date_format:Y-m-d', 'before_or_equal:today'],
            'view.to' => ['required_with:view', 'date_format:Y-m-d', 'after_or_equal:view.from', 'before_or_equal:today'],
            ...$this->scopeRules('view.scope'),
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            $this->checkSpan($validator, 'view.from', 'view.to');
            $this->checkScopePlace($validator, 'view.scope');
        }];
    }
}
