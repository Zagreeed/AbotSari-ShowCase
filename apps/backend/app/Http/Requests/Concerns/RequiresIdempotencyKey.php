<?php

namespace App\Http\Requests\Concerns;

trait RequiresIdempotencyKey
{
    protected function mergeIdempotencyKey(): void
    {
        $this->merge(['Idempotency-Key' => $this->header('Idempotency-Key')]);
    }

    /** @return list<string> */
    protected function idempotencyRules(): array
    {
        return ['required', 'string', 'max:150', 'regex:/^[A-Za-z0-9._:-]+$/'];
    }

    public function idempotencyKey(): string
    {
        return (string) $this->header('Idempotency-Key');
    }
}
