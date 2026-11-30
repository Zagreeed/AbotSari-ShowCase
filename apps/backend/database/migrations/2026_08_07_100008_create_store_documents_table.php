<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('store_documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('store_id')->constrained()->restrictOnDelete();
            $table->foreignId('private_file_id')->constrained()->restrictOnDelete();
            $table->string('document_type', 64);
            $table->string('review_status', 32)->default('pending');
            $table->foreignId('reviewed_by_administrator_profile_id')->nullable()->constrained('administrator_profiles')->nullOnDelete();
            $table->text('review_reason')->nullable();
            $table->date('expires_on')->nullable();
            $table->foreignId('replaces_document_id')->nullable()->constrained('store_documents')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['store_id', 'document_type', 'review_status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('store_documents');
    }
};
