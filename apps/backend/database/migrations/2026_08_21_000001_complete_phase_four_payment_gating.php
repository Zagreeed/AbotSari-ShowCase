<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payment_obligations', function (Blueprint $table): void {
            $table->string('payment_method', 24)->nullable()->after('due_stage')->index();
            $table->foreignId('payment_receiver_snapshot_id')->nullable()->after('payment_method')->constrained('payment_receiver_snapshots')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('payment_obligations', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('payment_receiver_snapshot_id');
            $table->dropIndex(['payment_method']);
            $table->dropColumn('payment_method');
        });
    }
};
