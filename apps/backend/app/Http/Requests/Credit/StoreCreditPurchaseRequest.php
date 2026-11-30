<?php

namespace App\Http\Requests\Credit;

use App\Http\Requests\Concerns\RequiresIdempotencyKey;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** The owner only picks a plan; how they pay is chosen on the PayMongo checkout page. */
class StoreCreditPurchaseRequest extends FormRequest
{
    use RequiresIdempotencyKey;

    public function authorize(): bool
    {
        return $this->user()?->storeOwnerProfile !== null;
    }

    protected function prepareForValidation(): void
    {
        $this->mergeIdempotencyKey();
    }

    public function rules(): array
    {
        return [
            'Idempotency-Key' => $this->idempotencyRules(),
            'credit_plan_id' => ['required', 'integer', Rule::exists('credit_plans', 'id')->where('is_active', true)->whereNull('deleted_at')],
            'pin' => ['prohibited'], 'otp' => ['prohibited'], 'password' => ['prohibited'],
            'wallet_secret' => ['prohibited'], 'credentials' => ['prohibited'],
        ];
    }
}
