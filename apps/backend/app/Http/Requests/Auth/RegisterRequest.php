<?php

namespace App\Http\Requests\Auth;

use App\Data\Auth\RegisterData;
use App\Enums\UserRole;
use App\Http\Requests\Concerns\NormalizesMobileNumber;
use Dedoc\Scramble\Attributes\IgnoreParam;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Password;

/**
 * Registration payload. Clients must omit role because each endpoint assigns its canonical role.
 */
#[IgnoreParam('role', in: 'body')]
class RegisterRequest extends FormRequest
{
    use NormalizesMobileNumber;

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'mobile_number' => $this->normalizedMobileNumber($this->input('mobile_number')),
            'email' => strtolower(trim((string) $this->input('email'))),
        ]);
    }

    public function rules(): array
    {
        return ['first_name' => ['required', 'string', 'max:100'], 'last_name' => ['required', 'string', 'max:100'], 'email' => ['required', 'email', 'max:255', 'unique:users,email'], 'mobile_number' => ['required', 'regex:/^\+639\d{9}$/', 'unique:users,mobile_number'], 'password' => ['required', Password::defaults(), 'confirmed'], 'role' => ['prohibited'], 'device_name' => ['required', 'string', 'max:100']];
    }

    public function toData(UserRole $role): RegisterData
    {
        $validated = $this->validated();

        return new RegisterData($validated['first_name'], $validated['last_name'], $validated['email'], $validated['mobile_number'], $validated['password'], $role, $validated['device_name']);
    }
}
