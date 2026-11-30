<?php

namespace App\Console\Commands;

use App\Actions\StoreApplication\CreateStoreApplication;
use App\Actions\StoreApplication\SubmitStoreApplication;
use App\Actions\StoreApplication\UploadStoreDocument;
use App\Enums\DocumentType;
use App\Enums\StoreListingStatus;
use App\Enums\UserRole;
use App\Models\AdministratorProfile;
use App\Models\User;
use App\Services\Admin\StoreApplicationReviewService;
use App\Services\Admin\StoreListingService;
use Illuminate\Console\Command;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * Fills the admin review queue with applications in every review state, through the same actions the
 * owner app and the admin API use. Each run adds a new batch; nothing is deleted.
 */
class DevSeedApplicationsCommand extends Command
{
    protected $signature = 'applications:dev-seed';

    protected $description = 'Local only: seed store applications in every review state for the admin console';

    /** [store, owner, barangay, city, state, hours since submitted] */
    private const APPLICATIONS = [
        ['Tindahan ni Rosa', 'Rosa Dizon', 'Lahug', 'Cebu City', 'waiting', 50],
        ["Joy's Sari-Sari", 'Joy Bautista', 'Banilad', 'Cebu City', 'waiting', 33],
        ['Lola Pacing Store', 'Pacita Ramos', 'Pardo', 'Cebu City', 'waiting', 19],
        ['Tita Merly Mini Mart', 'Merly Gonzaga', 'Tipolo', 'Mandaue City', 'waiting', 6],
        ['Aling Nena Store', 'Nena Villanueva', 'Subangdaku', 'Mandaue City', 'expired', 3],
        ['Kuya Ben Variety', 'Ben Santos', 'Talamban', 'Cebu City', 'changes', 80],
        ['Mang Tonyo Store', 'Antonio Cruz', 'Basak', 'Mandaue City', 'changes', 60],
        ['Sari-Sari ni Ising', 'Isabel Reyes', 'Guadalupe', 'Cebu City', 'listed', 120],
        ['Bahay Kubo Store', 'Lito Garcia', 'Mabolo', 'Cebu City', 'approved', 100],
        ['Test Store 123', 'Mark Lim', 'Centro', 'Mandaue City', 'rejected', 90],
    ];

    public function handle(
        CreateStoreApplication $create,
        UploadStoreDocument $upload,
        SubmitStoreApplication $submit,
        StoreApplicationReviewService $review,
        StoreListingService $listing,
    ): int {
        if (! app()->environment('local', 'testing')) {
            $this->error('applications:dev-seed only runs in the local or testing environment.');

            return self::FAILURE;
        }
        $admin = AdministratorProfile::query()->with('user')->first();
        if (! $admin) {
            $this->error('No administrator exists. Run php artisan admin:provision first.');

            return self::FAILURE;
        }

        $batch = Str::lower(Str::random(5));
        foreach (self::APPLICATIONS as $i => [$name, $owner, $barangay, $city, $state, $hoursAgo]) {
            [$first, $last] = explode(' ', $owner, 2);
            $user = User::create([
                'role' => UserRole::StoreOwner, 'first_name' => $first, 'last_name' => $last,
                'email' => "dev-applicant-{$batch}-{$i}@abotsari.local", 'mobile_number' => '+639'.random_int(100000000, 999999999),
                'email_verified_at' => now(), 'mobile_verified_at' => now(), 'password' => Hash::make(Str::random(32)), 'is_active' => true,
            ]);
            $store = $create->handle($user->storeOwnerProfile()->create(), [
                'name' => $name, 'address' => (100 + $i).' Gorordo Ave', 'barangay' => $barangay, 'city' => $city,
                'latitude' => 10.33 + $i / 200, 'longitude' => 123.90 + $i / 200, 'description' => 'Seeded for the admin review queue.',
            ], (string) Str::uuid());
            foreach (range(1, 7) as $weekday) {
                $store->operatingHours()->create(['weekday' => $weekday, 'is_closed' => $weekday === 7, 'opens_at' => '07:00:00', 'closes_at' => '21:00:00']);
            }
            foreach (DocumentType::cases() as $type) {
                $expires = match (true) {
                    $type === DocumentType::StorePhoto => null,
                    $state === 'expired' && $type === DocumentType::GovernmentId => now('Asia/Manila')->subDays(2)->toDateString(),
                    default => now('Asia/Manila')->addMonths(6 + $i)->toDateString(),
                };
                $upload->handle($store, $user, $type, $this->document($name, $type), $expires, (string) Str::uuid());
            }
            $store = $submit->handle($store, $user, (string) Str::uuid());
            $store->forceFill(['submitted_at' => now()->subHours($hoursAgo)])->save();

            $ids = $store->documents()->pluck('id')->all();
            match ($state) {
                'changes' => $review->requestChanges($admin, $store, 'The barangay clearance photo is cut off at the bottom. Please retake it flat, with all four corners visible.', $store->documents()->where('document_type', DocumentType::BarangayClearance)->pluck('id')->all(), (string) Str::uuid()),
                // Approval lists the store, so the approved-but-unlisted state is an admin unlisting it afterwards.
                'approved' => $listing->set($admin, $review->approve($admin, $store, $ids, (string) Str::uuid()), StoreListingStatus::Inactive, 'Unlisted while the storefront photo is retaken.', (string) Str::uuid()),
                'listed' => $review->approve($admin, $store, $ids, (string) Str::uuid()),
                'rejected' => $review->reject($admin, $store, 'This looks like a test application, not a real store.', (string) Str::uuid()),
                default => null,
            };
            $this->line(sprintf('  %-22s %-9s #%d', $name, $state, $store->id));
        }
        $this->info('Seeded '.count(self::APPLICATIONS)." applications (batch {$batch}).");

        return self::SUCCESS;
    }

    /** A labelled card standing in for the scanned document, so each one is told apart in the viewer. */
    private function document(string $store, DocumentType $type): UploadedFile
    {
        $image = imagecreatetruecolor(900, 620);
        [$r, $g, $b] = match ($type) {
            DocumentType::BusinessPermit => [246, 238, 226],
            DocumentType::GovernmentId => [228, 239, 235],
            DocumentType::BarangayClearance => [255, 240, 214],
            DocumentType::StorePhoto => [248, 231, 222],
        };
        imagefill($image, 0, 0, imagecolorallocate($image, $r, $g, $b));
        $ink = imagecolorallocate($image, 13, 31, 26);
        $rule = imagecolorallocate($image, 160, 150, 140);
        imagerectangle($image, 20, 20, 879, 599, $ink);
        imagestring($image, 5, 50, 60, strtoupper(str_replace('_', ' ', $type->value)), $ink);
        imagestring($image, 5, 50, 100, $store, $ink);
        imagestring($image, 3, 50, 140, 'Sample document seeded for local testing', $ink);
        foreach (range(0, 7) as $line) {
            imagefilledrectangle($image, 50, 200 + $line * 40, 350 + ($line * 97) % 450, 210 + $line * 40, $rule);
        }
        $path = tempnam(sys_get_temp_dir(), 'doc').'.png';
        imagepng($image, $path);
        imagedestroy($image);

        return new UploadedFile($path, "{$type->value}.png", 'image/png', null, true);
    }
}
