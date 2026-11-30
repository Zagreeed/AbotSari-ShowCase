<?php

namespace App\Http\Requests\Account;

use App\Data\Account\UpdateProfileData;
use App\Http\Requests\Concerns\NormalizesMobileNumber;
use Illuminate\Foundation\Http\FormRequest;

class UpdateProfileRequest extends FormRequest
{
    use NormalizesMobileNumber;

    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['mobile_number' => $this->normalizedMobileNumber($this->input('mobile_number'))]);
    }

    public function rules(): array
    {
        return ['first_name' => ['required', 'string', 'max:100'], 'last_name' => ['required', 'string', 'max:100'], 'mobile_number' => ['required', 'regex:/^\+639\d{9}$/', 'unique:users,mobile_number,'.$this->user()->id]];
    }

    public function toData(): UpdateProfileData
    {
        $data = $this->validated();

        return new UpdateProfileData($data['first_name'], $data['last_name'], $data['mobile_number']);
    }
}
