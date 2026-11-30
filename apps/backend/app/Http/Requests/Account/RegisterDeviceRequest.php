<?php

namespace App\Http\Requests\Account;

use App\Data\Account\RegisterDeviceData;
use Illuminate\Foundation\Http\FormRequest;

class RegisterDeviceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return ['platform' => ['required', 'in:android,ios'], 'push_token' => ['required', 'string', 'max:2048'], 'label' => ['nullable', 'string', 'max:100']];
    }

    public function toData(): RegisterDeviceData
    {
        $data = $this->validated();

        return new RegisterDeviceData($data['platform'], $data['push_token'], $data['label'] ?? null);
    }
}
