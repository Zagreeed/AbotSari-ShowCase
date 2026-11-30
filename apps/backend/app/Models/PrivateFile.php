<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class PrivateFile extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = ['uploaded_by_user_id', 'disk', 'path', 'original_name', 'mime_type', 'size_bytes', 'checksum_sha256', 'metadata'];

    protected $hidden = ['disk', 'path', 'metadata'];

    protected function casts(): array
    {
        return ['metadata' => 'array'];
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by_user_id');
    }
}
