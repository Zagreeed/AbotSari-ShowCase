<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AdminReportPin extends Model
{
    protected $fillable = ['user_id', 'section', 'label', 'scope', 'note'];

    protected function casts(): array
    {
        return ['scope' => 'array', 'note' => 'array'];
    }
}
