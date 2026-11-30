<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('email_verification_codes', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('code_hash');
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->timestamp('expires_at')->index();
            $table->timestamps();
        });

        Schema::table('devices', function (Blueprint $table): void {
            $table->foreignId('personal_access_token_id')->nullable()->after('user_id')->constrained('personal_access_tokens')->nullOnDelete();
            $table->index(['user_id', 'personal_access_token_id']);
        });
    }

    public function down(): void
    {
        Schema::table('devices', function (Blueprint $table): void {
            $table->dropForeign(['personal_access_token_id']);
            $table->dropIndex(['user_id', 'personal_access_token_id']);
            $table->dropColumn('personal_access_token_id');
        });
        Schema::dropIfExists('email_verification_codes');
    }
};
