<?php

namespace App\Models;

use App\Enums\ReportStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AdminReport extends Model
{
    protected $fillable = ['created_by_user_id', 'schedule_id', 'title', 'template', 'definition', 'step', 'status', 'progress', 'pages', 'private_file_id', 'error', 'summary', 'period_from', 'period_to', 'generated_at'];

    protected function casts(): array
    {
        return [
            'definition' => 'array',
            'progress' => 'array',
            'status' => ReportStatus::class,
            'period_from' => 'date:Y-m-d',
            'period_to' => 'date:Y-m-d',
            'generated_at' => 'datetime',
        ];
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_user_id');
    }

    public function schedule(): BelongsTo
    {
        return $this->belongsTo(AdminReportSchedule::class, 'schedule_id');
    }

    public function file(): BelongsTo
    {
        return $this->belongsTo(PrivateFile::class, 'private_file_id');
    }
}
