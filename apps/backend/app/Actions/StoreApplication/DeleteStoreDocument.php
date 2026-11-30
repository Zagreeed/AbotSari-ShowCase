<?php

namespace App\Actions\StoreApplication;

use App\Actions\Files\QueuePrivateFileCleanup;
use App\Models\StoreDocument;
use App\Models\User;
use Illuminate\Support\Facades\DB;

final class DeleteStoreDocument
{
    use RecordsApplicationEvidence;

    public function __construct(private QueuePrivateFileCleanup $cleanup) {}

    public function handle(StoreDocument $document, User $actor): void
    {
        $cleanupEventId = DB::transaction(function () use ($document, $actor): int {
            $locked = StoreDocument::query()->with('file')->lockForUpdate()->findOrFail($document->id);
            $cleanup = $this->cleanup->record($locked->file->disk, $locked->file->path, $locked->file::class, (int) $locked->file->id, $locked->file->metadata ?? []);
            $this->audit($locked->store, $actor, 'store_application.document_deleted', ['document_type' => $locked->document_type->value, 'document_id' => $locked->id]);
            $locked->delete();
            $locked->file->delete();

            return (int) $cleanup->id;
        });

        $this->cleanup->process($cleanupEventId);
    }
}
