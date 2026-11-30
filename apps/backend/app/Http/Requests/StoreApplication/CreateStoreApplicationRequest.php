<?php

namespace App\Http\Requests\StoreApplication;

use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use App\Models\Store;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\IgnoreParam;

#[IgnoreParam('Idempotency-Key', 'body')]
#[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying application creation.', required: true, type: 'string', infer: false)]
class CreateStoreApplicationRequest extends StoreApplicationRequest
{
    use RequiresIdempotencyKey;

    public function authorize(): bool
    {
        return $this->user()?->can('create', Store::class) === true;
    }

    protected function prepareForValidation(): void
    {
        parent::prepareForValidation();
        $this->mergeIdempotencyKey();
    }

    public function rules(): array
    {
        return ['Idempotency-Key' => $this->idempotencyRules()] + $this->applicationRules('required');
    }
}
