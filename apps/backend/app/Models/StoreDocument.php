<?php

namespace App\Models;

use App\Enums\DocumentReviewStatus;
use App\Enums\DocumentType;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class StoreDocument extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = ['store_id', 'private_file_id', 'document_type', 'review_status', 'reviewed_by_administrator_profile_id', 'review_reason', 'expires_on', 'replaces_document_id', 'reviewed_at'];

    protected function casts(): array
    {
        return ['document_type' => DocumentType::class, 'review_status' => DocumentReviewStatus::class, 'expires_on' => 'date', 'reviewed_at' => 'datetime'];
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }

    public function file(): BelongsTo
    {
        return $this->belongsTo(PrivateFile::class, 'private_file_id');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(AdministratorProfile::class, 'reviewed_by_administrator_profile_id');
    }

    public function replacedDocument(): BelongsTo
    {
        return $this->belongsTo(self::class, 'replaces_document_id');
    }
}
