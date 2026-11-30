<?php

use App\Models\OutboxEvent;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('outbox_events', function (Blueprint $table): void {
            $table->unsignedBigInteger('aggregate_id')->nullable()->change();
        });
    }

    public function down(): void
    {
        DB::table('outbox_events')->whereNull('aggregate_id')->orderBy('id')->each(function (object $event): void {
            DB::table('outbox_events')->where('id', $event->id)->update([
                'aggregate_type' => OutboxEvent::class,
                'aggregate_id' => $event->id,
            ]);
        });
        Schema::table('outbox_events', function (Blueprint $table): void {
            $table->unsignedBigInteger('aggregate_id')->nullable(false)->change();
        });
    }
};
