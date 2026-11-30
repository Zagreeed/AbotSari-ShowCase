<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\Admin\Concerns\ValidatesReportDefinition;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/** Saves a draft as it is edited: the settings sent replace the old ones whole, so a repeated save changes nothing. */
class UpdateReportRequest extends FormRequest
{
    use ValidatesReportDefinition;

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'title' => ['sometimes', 'string', 'max:120'],
            /** The builder step the admin is on: 1 Purpose, 2 Scope, 3 Content, 4 Review. */
            'step' => ['sometimes', 'integer', 'between:1,4'],
            ...$this->definitionRules(),
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($this->has('definition')) {
                $this->checkDefinition($validator);
            }
        }];
    }
}
