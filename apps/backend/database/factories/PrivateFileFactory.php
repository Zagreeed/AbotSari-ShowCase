<?php

namespace Database\Factories;

use App\Models\PrivateFile;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<PrivateFile> */
class PrivateFileFactory extends Factory
{
    public function definition(): array
    {
        return [
            'uploaded_by_user_id' => User::factory(),
            'disk' => 'local',
            'path' => 'test-private-files/'.fake()->uuid().'.jpg',
            'original_name' => 'evidence.jpg',
            'mime_type' => 'image/jpeg',
            'size_bytes' => 128,
            'checksum_sha256' => hash('sha256', fake()->uuid()),
            'metadata' => ['metadata_stripped' => true],
        ];
    }
}
