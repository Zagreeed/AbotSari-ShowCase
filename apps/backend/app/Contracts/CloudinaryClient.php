<?php

namespace App\Contracts;

interface CloudinaryClient
{
    /** @param array<string, mixed> $options
     * @return array<string, mixed>
     */
    public function upload(string $bytes, array $options): array;

    /** @return resource */
    public function download(string $assetId): mixed;

    /** @return array<string, mixed> */
    public function destroyByAssetId(string $assetId, bool $invalidate): array;

    /** @return array<string, mixed> */
    public function destroyByPublicId(string $publicId, string $resourceType, string $deliveryType, bool $invalidate): array;

    /** @return array<string, mixed>|null */
    public function findByPublicId(string $publicId, string $resourceType, string $deliveryType): ?array;

    public function countAuthenticatedImagesByPrefix(string $prefix): int;
}
