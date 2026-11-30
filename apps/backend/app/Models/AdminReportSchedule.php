<?php

namespace App\Models;

use App\Enums\ReportFrequency;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AdminReportSchedule extends Model
{
    protected $fillable = ['created_by_user_id', 'title', 'template', 'definition', 'frequency', 'day', 'time', 'recipients', 'active', 'last_run_at', 'next_run_at'];

    protected function casts(): array
    {
        return [
            'definition' => 'array',
            'recipients' => 'array',
            'frequency' => ReportFrequency::class,
            'active' => 'boolean',
            'last_run_at' => 'datetime',
            'next_run_at' => 'datetime',
        ];
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_user_id');
    }
}
