<?php

namespace App\Console\Commands;

use App\Actions\Booking\ExpireBookings;
use Illuminate\Console\Command;

class ExpireBookingsCommand extends Command
{
    protected $signature = 'bookings:expire';

    protected $description = 'Expire due pending requests and active parcel reservations';

    public function handle(ExpireBookings $action): int
    {
        $this->info("Expired {$action->handleDue()} booking(s).");

        return self::SUCCESS;
    }
}
