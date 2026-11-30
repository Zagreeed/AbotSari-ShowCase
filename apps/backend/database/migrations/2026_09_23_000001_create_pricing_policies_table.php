<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The Administrator pricing policy (ABOTSARI_PRICING_MODEL.md section 4) is append-only: every save
 * is a new version row and the highest version is in force. Version 1 is inserted here rather than
 * by a seeder because the system has no valid state without a policy, tests and deploys run
 * migrations (not seeders), and the store-settings backfill reads it.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pricing_policies', function (Blueprint $table): void {
            $table->id();
            $table->unsignedInteger('version')->unique();
            $table->decimal('small_fee_min', 12, 2);
            $table->decimal('small_fee_max', 12, 2);
            $table->decimal('small_fee_default', 12, 2);
            $table->decimal('medium_fee_min', 12, 2);
            $table->decimal('medium_fee_max', 12, 2);
            $table->decimal('medium_fee_default', 12, 2);
            $table->decimal('conversion_rate_min', 5, 2);
            $table->decimal('conversion_rate_max', 5, 2);
            $table->decimal('conversion_rate_default', 5, 2);
            $table->decimal('deferred_premium_rate_min', 5, 2);
            $table->decimal('deferred_premium_rate_max', 5, 2);
            $table->decimal('deferred_premium_rate_default', 5, 2);
            $table->unsignedSmallInteger('welcome_credits');
            $table->text('reason');
            $table->foreignId('actor_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedInteger('stores_adjusted')->default(0);
            $table->timestamp('created_at')->nullable();
        });

        DB::table('pricing_policies')->insert([
            'version' => 1,
            'small_fee_min' => '20.00',
            'small_fee_max' => '40.00',
            'small_fee_default' => '20.00',
            'medium_fee_min' => '30.00',
            'medium_fee_max' => '60.00',
            'medium_fee_default' => '30.00',
            'conversion_rate_min' => '2.00',
            'conversion_rate_max' => '5.00',
            'conversion_rate_default' => '2.00',
            'deferred_premium_rate_min' => '0.00',
            'deferred_premium_rate_max' => '5.00',
            'deferred_premium_rate_default' => '3.00',
            'welcome_credits' => 5,
            'reason' => 'Launch values (ABOTSARI_PRICING_MODEL.md 4.1)',
            'actor_user_id' => null,
            'stores_adjusted' => 0,
            'created_at' => now(),
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('pricing_policies');
    }
};
