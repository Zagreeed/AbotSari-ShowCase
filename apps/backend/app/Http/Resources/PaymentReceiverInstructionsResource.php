<?php

namespace App\Http\Resources;

use App\Models\PaymentReceiverSnapshot;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin PaymentReceiverSnapshot */
class PaymentReceiverInstructionsResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'provider' => $this->provider->value,
            'account_identifier' => $this->account_identifier,
            'masked_identifier' => $this->masked_identifier,
            'payment_instructions' => $this->payment_instructions,
            'has_private_qr' => $this->private_qr_file_id !== null,
        ];
    }
}
