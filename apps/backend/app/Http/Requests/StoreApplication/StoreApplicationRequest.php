<?php

namespace App\Http\Requests\StoreApplication;

use App\Models\Store;
use Illuminate\Foundation\Http\FormRequest;

abstract class StoreApplicationRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        foreach (['name', 'address', 'barangay', 'city', 'description'] as $field) {
            if (is_string($this->input($field))) {
                $this->merge([$field => trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $this->input($field)) ?? '')]);
            }
        }
    }

    protected function applicationRules(string $presence): array
    {
        return [
            'name' => [$presence, 'string', 'max:200'],
            'address' => [$presence, 'string', 'max:2000'],
            'barangay' => [$presence, 'string', 'max:100'],
            'city' => [$presence, 'string', 'max:100'],
            'latitude' => [$presence, 'numeric', 'between:-90,90'],
            'longitude' => [$presence, 'numeric', 'between:-180,180'],
            'description' => ['sometimes', 'nullable', 'string', 'max:3000'],
        ];
    }

    public function storeApplication(): ?Store
    {
        return $this->user()?->storeOwnerProfile?->currentStore;
    }
}
