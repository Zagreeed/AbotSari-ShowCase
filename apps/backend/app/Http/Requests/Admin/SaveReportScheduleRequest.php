<?php

namespace App\Http\Requests\Admin;

use App\Enums\ReportFrequency;
use App\Enums\UserRole;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Repeats a report: weekly on a weekday (1 Monday to 7 Sunday) or monthly and quarterly on a day of
 * the month (1 to 28), at a Manila time, each run covering the previous full week, month or quarter.
 * Recipients are active administrators; they get an email with a link, never the file.
 */
class SaveReportScheduleRequest extends AdminMutationRequest
{
    public function rules(): array
    {
        $creating = $this->isMethod('post');

        return [
            ...($creating ? parent::rules() : []),
            'report_id' => [$creating ? 'required' : 'prohibited', 'integer', 'exists:admin_reports,id'],
            'frequency' => [$creating ? 'required' : 'sometimes', Rule::enum(ReportFrequency::class)],
            'day' => [$creating ? 'required' : 'sometimes', 'integer', 'between:1,28'],
            'time' => [$creating ? 'required' : 'sometimes', 'date_format:H:i'],
            'recipients' => [$creating ? 'required' : 'sometimes', 'array', 'min:1', 'max:20'],
            'recipients.*' => ['integer', 'distinct', Rule::exists('users', 'id')->where('role', UserRole::Administrator->value)->where('is_active', true)],
            'active' => ['sometimes', 'boolean'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($validator->errors()->isEmpty() && $this->input('frequency') === ReportFrequency::Weekly->value && (int) $this->input('day') > 7) {
                $validator->errors()->add('day', 'A weekly schedule runs on a weekday, 1 (Monday) to 7 (Sunday).');
            }
        }];
    }
}
