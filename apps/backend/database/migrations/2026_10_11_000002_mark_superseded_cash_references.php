<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /** Cash placeholders a recorded settlement replaced were stored as rejected. Nobody rejected them. */
    public function up(): void
    {
        DB::table('payment_references')
            ->where('payment_method', 'cash')
            ->where('status', 'rejected')
            ->where('rejection_reason', 'Superseded by a recorded cash settlement.')
            ->update(['status' => 'superseded', 'rejection_reason' => null, 'rejected_at' => null]);
    }

    public function down(): void
    {
        DB::table('payment_references')
            ->where('payment_method', 'cash')
            ->where('status', 'superseded')
            ->update(['status' => 'rejected', 'rejection_reason' => 'Superseded by a recorded cash settlement.', 'rejected_at' => DB::raw('updated_at')]);
    }
};
