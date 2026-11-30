<?php

namespace App\Http\Resources;

use App\Enums\PaymentMethod;
use App\Models\Store;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Store */
class CodOptionsResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $settings = $this->settings;
        $providers = $this->paymentMethods->filter(fn ($method): bool => $method->is_enabled
            && in_array($method->method, PaymentMethod::digital(), true)
            && filled($method->account_identifier))->pluck('method')->map(fn (PaymentMethod $method): string => $method->value)->values();
        $digital = (bool) $settings?->digital_cod_prefunding_enabled && $providers->isNotEmpty();

        return [
            'digital_prefunding_enabled' => $digital,
            'supported_digital_providers' => $providers,
            'effective_conversion_rate' => $digital && $settings->cod_conversion_enabled ? $settings->cod_conversion_rate : '0.00',
            'max_digital_cod_amount' => $digital ? $settings->max_digital_cod_amount : '0.00',
            'mixed_funding_enabled' => $digital && (bool) $settings->mixed_cod_funding_enabled && $this->paymentMethods->contains(fn ($method): bool => $method->method === PaymentMethod::Cash && $method->is_enabled),
            'deferred_cod_enabled' => (bool) $settings?->deferred_cod_enabled,
            'max_deferred_cod_amount' => $settings?->deferred_cod_enabled ? $settings->max_deferred_cod_amount : '0.00',
            'deferred_cod_premium_rate' => $settings?->deferred_cod_enabled ? $settings->deferred_cod_premium_rate : '0.00',
        ];
    }
}
