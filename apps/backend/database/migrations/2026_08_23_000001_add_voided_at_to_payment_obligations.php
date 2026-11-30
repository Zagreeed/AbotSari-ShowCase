<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payment_obligations', function (Blueprint $table): void {
            $table->timestamp('voided_at')->nullable()->after('source_key');
        });
    }

    public function down(): void
    {
        Schema::table('payment_obligations', function (Blueprint $table): void {
            $table->dropColumn('voided_at');
        });
    }
};
