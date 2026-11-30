<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DeferredCodReimbursementOptionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'payment_method' => (string) $this->resource['payment_method'],
            'conversion_fee' => (string) $this->resource['conversion_fee'],
            'premium_fee' => (string) $this->resource['premium_fee'],
            // Non-zero only on a claim-settled booking, where the counter payment also covers the
            // booking service fee. Every other reimbursement paid its fee before activation.
            'service_fee' => (string) $this->resource['service_fee'],
            'total_due' => (string) $this->resource['total_due'],
        ];
    }
}
