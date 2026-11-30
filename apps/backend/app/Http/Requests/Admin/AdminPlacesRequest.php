<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\Admin\Concerns\ScopesAnalytics;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/** A place-name search, or the place whose children to list (the regions when left out). */
class AdminPlacesRequest extends FormRequest
{
    use ScopesAnalytics;

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $scope = $this->scopeRules();

        return [
            /** Part of a region, province, city or barangay name. */
            'search' => ['sometimes', 'string', 'min:2', 'max:60'],
            'level' => $scope['level'],
            'area' => $scope['area'],
        ];
    }

    public function after(): array
    {
        return [fn (Validator $validator) => $this->checkScope($validator)];
    }
}
