<?php

namespace App\Http\Requests\Auth;

use App\Data\Auth\LoginData;
use App\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class LoginRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
            'device_name' => ['required', 'string', 'max:100'],
            // The sign-in page the person used. An account of the other role is refused (403 ACCOUNT_ROLE_MISMATCH).
            'role' => ['required', Rule::enum(UserRole::class)->only([UserRole::Shopper, UserRole::StoreOwner])],
        ];
    }

    public function toData(): LoginData
    {
        $data = $this->validated();

        return new LoginData(strtolower($data['email']), $data['password'], $data['device_name'], UserRole::from($data['role']));
    }
}
