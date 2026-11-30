<?php

namespace App\Http\Resources;

use App\Models\PricingPolicy;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin User */
class UserResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'first_name' => $this->first_name,
            'last_name' => $this->last_name,
            'email' => $this->email,
            'email_verified_at' => $this->email_verified_at,
            'email_verified' => $this->email_verified_at !== null,
            'mobile_number' => $this->mobile_number,
            'role' => $this->role,
            'is_active' => (bool) $this->is_active,
            // `display_name` is how stores see this shopper: first name and last initial, as on bookings and ratings.
            'shopper_profile' => $this->whenLoaded('shopperProfile', fn (): array => ['id' => $this->shopperProfile->id, 'default_address' => $this->shopperProfile->default_address, 'display_name' => $this->first_name.' '.mb_substr($this->last_name, 0, 1).'.']),
            'store_owner_profile' => $this->whenLoaded('storeOwnerProfile', fn (): array => ['id' => $this->storeOwnerProfile->id, 'welcome_credits' => $this->welcomeCredits()]),
            'administrator_profile' => $this->whenLoaded('administratorProfile', fn (): array => ['id' => $this->administratorProfile->id, 'mfa_required' => (bool) $this->administratorProfile->mfa_required]),
        ];
    }

    /**
     * What approval would grant under the policy in force now; never a record of a past grant (an
     * approved store's grant is on its application and in its ledger). Read without failing, so a
     * missing policy cannot break login or /me.
     */
    private function welcomeCredits(): int
    {
        return (int) PricingPolicy::query()->orderByDesc('version')->value('welcome_credits');
    }
}
