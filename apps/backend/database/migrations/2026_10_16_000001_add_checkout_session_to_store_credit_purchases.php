<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Credit purchases are paid through a PayMongo hosted checkout session instead of a proof upload. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('store_credit_purchases', function (Blueprint $table) {
            $table->string('checkout_session_id', 64)->nullable()->unique();
            $table->text('checkout_url')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('store_credit_purchases', function (Blueprint $table) {
            $table->dropUnique(['checkout_session_id']);
            $table->dropColumn(['checkout_session_id', 'checkout_url']);
        });
    }
};
