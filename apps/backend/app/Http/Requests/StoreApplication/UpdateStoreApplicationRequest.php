<?php

namespace App\Http\Requests\StoreApplication;

use Illuminate\Validation\Validator;

class UpdateStoreApplicationRequest extends StoreApplicationRequest
{
    public function authorize(): bool
    {
        return $this->storeApplication() !== null && $this->user()?->can('updateApplication', $this->storeApplication()) === true;
    }

    public function rules(): array
    {
        return $this->applicationRules('sometimes');
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            if (! $this->hasAny(['name', 'address', 'barangay', 'city', 'latitude', 'longitude', 'description'])) {
                $validator->errors()->add('application', 'At least one application field must be provided.');
            }
        }];
    }
}
