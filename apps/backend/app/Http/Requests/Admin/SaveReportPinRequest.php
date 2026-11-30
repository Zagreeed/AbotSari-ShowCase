<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\Admin\Concerns\ValidatesReportDefinition;
use App\Services\Admin\Reports\ReportCatalogue;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/** Pins an Analytics chapter or finding to your reports, with the filters it was showing and an optional note. */
class SaveReportPinRequest extends AdminMutationRequest
{
    use ValidatesReportDefinition;

    public function rules(): array
    {
        return [
            ...parent::rules(),
            'section' => ['required', Rule::in(ReportCatalogue::PINNABLE)],
            'label' => ['required', 'string', 'max:120'],
            ...$this->scopeRules('scope'),
            ...$this->noteRules('note'),
            /** For a finding: which one the note is about (near_full, unanswered_on_demand, shoppers_outgrowing_stores, fastest_growing_type, low_credit). */
            'finding' => ['nullable', 'required_if:section,findings', 'prohibited_unless:section,findings', Rule::in(['near_full', 'unanswered_on_demand', 'shoppers_outgrowing_stores', 'fastest_growing_type', 'low_credit'])],
        ];
    }

    public function after(): array
    {
        return [fn (Validator $validator) => $this->checkScopePlace($validator, 'scope')];
    }
}
