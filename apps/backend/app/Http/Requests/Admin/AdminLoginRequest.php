<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class AdminLoginRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $email = $this->input('email');

        $this->merge(['email' => is_string($email) ? strtolower(trim($email)) : $email]);
    }

    public function rules(): array
    {
        return ['email' => ['required', 'email', 'max:255']];
    }
}
