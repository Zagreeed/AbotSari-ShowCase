<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AdminAlertResource extends JsonResource
{
    /**
     * @return array{
     *     id: string,
     *     severity: string,
     *     type: string,
     *     message: string,
     *     context: array<string, mixed>,
     *     occurred_at: string|null
     * }
     */
    public function toArray(Request $request): array
    {
        return $this->resource;
    }
}
