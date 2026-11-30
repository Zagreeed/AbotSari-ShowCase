<?php

namespace App\Actions\StoreApplication;

use App\Actions\Files\QueuePrivateFileCleanup;
use App\Actions\Support\RunIdempotently;
use App\Enums\DocumentReviewStatus;
use App\Enums\DocumentType;
use App\Enums\StoreApplicationStatus;
use App\Models\Store;
use App\Models\StoreDocument;
use App\Models\User;
use App\Services\Files\PrivateDocumentStorage;
use App\Support\StagedPrivateUpload;
use Illuminate\Http\UploadedFile;
use LogicException;
use Throwable;

final class UploadStoreDocument
{
    use RecordsApplicationEvidence;

    public function __construct(private RunIdempotently $idempotency, private PrivateDocumentStorage $storage, private QueuePrivateFileCleanup $cleanup) {}

    /**
     * $live is the approved owner replacing the storefront photo: it skips review and shows to shoppers
     * at once, under its own idempotency scope and audit action.
     */
    public function handle(Store $store, User $actor, DocumentType $type, UploadedFile $upload, ?string $expiresOn, string $key, bool $live = false): Store
    {
        // Only an approved store's own storefront photo skips review; never an ID or a permit.
        if ($live && ($type !== DocumentType::StorePhoto || $store->application_status !== StoreApplicationStatus::Approved)) {
            throw new LogicException('Only an approved store\'s storefront photo can go live without review.');
        }
        $scope = $live ? 'store.photo.upload' : 'store-application.document.upload';
        $checksum = hash_file('sha256', $upload->getRealPath());
        $payload = [
            'store_id' => $store->id, 'document_type' => $type->value, 'checksum' => $checksum, 'expires_on' => $expiresOn,
        ];
        /** @var StoreDocument|null $replayed */
        $replayed = $this->idempotency->replayExistingModel($actor, $scope, $key, $payload);
        if ($replayed) {
            return Store::query()->with(['documents.file', 'statusHistories'])->findOrFail($replayed->store_id);
        }

        $stagedUpload = StagedPrivateUpload::document($this->storage, $upload);
        $initialLocator = $stagedUpload->locator();
        $newLocators = [$initialLocator['driver']."\0".$initialLocator['path'] => $initialLocator];
        $committedLocator = null;
        $oldCleanupEventId = null;

        try {
            /** @var StoreDocument $document */
            $document = $this->idempotency->model($actor, $scope, $key, $payload, function () use ($store, $actor, $type, $expiresOn, $stagedUpload, $live, &$committedLocator, &$oldCleanupEventId): StoreDocument {
                $committedLocator = null;
                $oldCleanupEventId = null;
                $locked = Store::query()->lockForUpdate()->findOrFail($store->id);
                $previous = $locked->documents()->with('file')->where('document_type', $type->value)->latest('id')->first();
                $locator = $stagedUpload->locator();
                $committedLocator = $locator;
                $file = $stagedUpload->persist($actor->id);
                $document = $locked->documents()->create([
                    'private_file_id' => $file->id,
                    'document_type' => $type,
                    'review_status' => $live ? DocumentReviewStatus::Approved : DocumentReviewStatus::Pending,
                    'reviewed_at' => $live ? now() : null,
                    'expires_on' => $expiresOn,
                    'replaces_document_id' => $previous?->id,
                ]);
                if ($previous) {
                    $oldCleanupEventId = $this->cleanup->record($previous->file->disk, $previous->file->path, $previous->file::class, (int) $previous->file->id, $previous->file->metadata ?? [])->id;
                    $previous->delete();
                    $previous->file->delete();
                }
                $this->audit($locked, $actor, $live ? 'store.photo.updated' : 'store_application.document_uploaded', ['document_type' => $type->value, 'document_id' => $document->id]);

                return $document;
            });
        } catch (Throwable $exception) {
            foreach ($newLocators as $locator) {
                $cleanup = $this->cleanup->record($locator['driver'], $locator['path'], Store::class, (int) $store->id, $locator['metadata']);
                $this->cleanup->process((int) $cleanup->id);
            }
            throw $exception;
        }

        $committedKey = $committedLocator ? $committedLocator['driver']."\0".$committedLocator['path'] : null;
        foreach (array_diff_key($newLocators, $committedKey ? [$committedKey => true] : []) as $locator) {
            $cleanup = $this->cleanup->record($locator['driver'], $locator['path'], Store::class, (int) $store->id, $locator['metadata']);
            $this->cleanup->process((int) $cleanup->id);
        }
        if ($oldCleanupEventId !== null) {
            $this->cleanup->process((int) $oldCleanupEventId);
        }

        return Store::query()->with(['documents.file', 'statusHistories'])->findOrFail($document->store_id);
    }
}
