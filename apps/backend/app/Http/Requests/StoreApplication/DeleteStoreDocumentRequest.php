<?php

namespace App\Http\Requests\StoreApplication;

use App\Models\StoreDocument;
use Illuminate\Foundation\Http\FormRequest;

class DeleteStoreDocumentRequest extends FormRequest
{
    public function authorize(): bool
    {
        $store = $this->user()?->storeOwnerProfile?->currentStore;
        $document = StoreDocument::query()->find($this->route('document'));

        return $store !== null && $document?->store_id === $store->id && $this->user()?->can('updateApplication', $store) === true;
    }

    public function rules(): array
    {
        return [];
    }
}
