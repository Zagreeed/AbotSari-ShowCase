<?php

namespace App\Jobs;

use App\Contracts\PrivateFileStore;
use App\Enums\ReportStatus;
use App\Models\AdminReport;
use App\Models\PrivateFile;
use App\Models\User;
use App\Notifications\ReportReady;
use App\Services\Admin\Reports\ReportDocument;
use App\Services\AuditRecorder;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Spatie\LaravelPdf\Facades\Pdf;
use Throwable;

/**
 * Builds a report's PDF: works out each section (recording progress so the console can show it),
 * prints the pages with the configured PDF driver, keeps the file as a private file, and marks the
 * report ready. A scheduled report then mails its recipients a link. Any failure keeps the settings
 * and marks the report failed, so it can be retried.
 */
class RenderReport implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout = 600;

    /** Private files on Cloudinary are capped at 5 MB. */
    private const MAX_BYTES = 5 * 1024 * 1024;

    public function __construct(public readonly int $reportId) {}

    public function handle(ReportDocument $document, PrivateFileStore $files, AuditRecorder $audit): void
    {
        $report = AdminReport::query()->with('author')->find($this->reportId);
        if ($report === null || $report->status !== ReportStatus::Building) {
            return;
        }

        $built = $document->build($report, function (int $done, int $total, string $label) use ($report): void {
            AdminReport::query()->whereKey($report->id)->update(['progress' => json_encode(['done' => $done, 'total' => $total, 'label' => $label])]);
        });
        AdminReport::query()->whereKey($report->id)->update(['progress' => json_encode(['done' => count($built['pages']), 'total' => count($built['pages']), 'label' => 'Printing '.count($built['pages']).' pages'])]);

        $bytes = Pdf::html($built['html'])->format('a4')->generatePdfContent();
        if (strlen($bytes) > self::MAX_BYTES) {
            throw new \RuntimeException('The PDF came out larger than 5 MB. Turn off some sections, or split it into two reports.');
        }
        $stored = $files->store($bytes, 'reports', 'pdf', 'raw');

        DB::transaction(function () use ($report, $stored, $bytes, $built, $audit): void {
            // Another worker may have given up on this report meanwhile; only a report still building is finished.
            if (AdminReport::query()->whereKey($report->id)->where('status', ReportStatus::Building->value)->lockForUpdate()->doesntExist()) {
                return;
            }
            $file = PrivateFile::query()->create([
                'uploaded_by_user_id' => $report->created_by_user_id,
                'disk' => $stored->driver,
                'path' => $stored->path,
                'original_name' => str($report->title)->slug()->limit(80, '')->append('.pdf')->toString(),
                'mime_type' => 'application/pdf',
                'size_bytes' => strlen($bytes),
                'checksum_sha256' => hash('sha256', $bytes),
                'metadata' => $stored->metadata ?: null,
            ]);
            $report->update([
                'status' => ReportStatus::Ready,
                'private_file_id' => $file->id,
                'pages' => count($built['pages']),
                'summary' => $built['summary'],
                'progress' => null,
                'error' => null,
                'generated_at' => now(),
            ]);
            // A scheduled run has no administrator behind it: the audit row is the system's.
            $audit->record($report->schedule_id === null ? $report->author : null, $report, 'report.generated', metadata: ['pages' => count($built['pages']), 'scheduled' => $report->schedule_id !== null]);
        });

        if ($report->schedule_id !== null) {
            $recipients = User::query()->whereIn('id', (array) $report->schedule?->recipients)->where('is_active', true)->get();
            foreach ($recipients as $recipient) {
                $recipient->notify(new ReportReady($report));
            }
        }
    }

    public function failed(?Throwable $exception): void
    {
        Log::warning('report.render_failed', ['report_id' => $this->reportId, 'error' => $exception?->getMessage()]);
        $message = $exception instanceof \RuntimeException && str_starts_with($exception->getMessage(), 'The PDF came out')
            ? $exception->getMessage()
            : 'The PDF couldn\'t be made. Your sections, notes and settings are kept.';
        AdminReport::query()->whereKey($this->reportId)->where('status', ReportStatus::Building->value)
            ->update(['status' => ReportStatus::Failed->value, 'error' => $message]);
    }
}
