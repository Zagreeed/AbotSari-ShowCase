<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Reports: drafts and built PDFs, schedules that repeat a report, and views pinned from Analytics. */
    public function up(): void
    {
        Schema::create('admin_report_schedules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('created_by_user_id')->constrained('users');
            $table->string('title', 120);
            $table->string('template', 40);
            $table->json('definition');
            $table->string('frequency', 20);
            // Weekly: ISO weekday 1-7. Monthly and quarterly: day of the month 1-28.
            $table->unsignedTinyInteger('day');
            $table->string('time', 5);
            $table->json('recipients');
            $table->boolean('active')->default(true);
            $table->timestamp('last_run_at')->nullable();
            $table->timestamp('next_run_at')->index();
            $table->timestamps();
        });

        Schema::create('admin_reports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('created_by_user_id')->constrained('users');
            $table->foreignId('schedule_id')->nullable()->constrained('admin_report_schedules')->nullOnDelete();
            $table->string('title', 120);
            $table->string('template', 40);
            $table->json('definition');
            $table->unsignedTinyInteger('step')->default(1);
            $table->string('status', 20)->index();
            $table->json('progress')->nullable();
            $table->unsignedSmallInteger('pages')->nullable();
            $table->foreignId('private_file_id')->nullable()->constrained('private_files')->restrictOnDelete();
            $table->string('error', 500)->nullable();
            $table->text('summary')->nullable();
            $table->date('period_from')->nullable();
            $table->date('period_to')->nullable();
            $table->timestamp('generated_at')->nullable();
            $table->timestamps();
            $table->index(['created_by_user_id', 'status']);
        });

        Schema::create('admin_report_pins', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('section', 40);
            $table->string('label', 120);
            $table->json('scope');
            $table->json('note')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('admin_report_pins');
        Schema::dropIfExists('admin_reports');
        Schema::dropIfExists('admin_report_schedules');
    }
};
