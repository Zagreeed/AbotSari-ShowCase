<?php

namespace App\Http\Requests\StoreApplication;

use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\IgnoreParam;
use Illuminate\Foundation\Http\FormRequest;

#[IgnoreParam('Idempotency-Key', 'body')]
#[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this state change.', required: true, type: 'string', infer: false)]
class ApplicationMutationRequest extends FormRequest
{
    use RequiresIdempotencyKey;

    public function authorize(): bool
    {
        $store = $this->user()?->storeOwnerProfile?->currentStore;
        $ability = $this->routeIs('store-application.submit') ? 'submitApplication' : 'withdrawApplication';

        return $store !== null && $this->user()?->can($ability, $store) === true;
    }

    protected function prepareForValidation(): void
    {
        $this->mergeIdempotencyKey();
    }

    public function rules(): array
    {
        return ['Idempotency-Key' => $this->idempotencyRules()];
    }
}
