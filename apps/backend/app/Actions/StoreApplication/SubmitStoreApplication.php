<?php

namespace App\Actions\StoreApplication;

use App\Actions\Support\RunIdempotently;
use App\Enums\DocumentReviewStatus;
use App\Enums\DocumentType;
use App\Enums\StoreApplicationStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Store;
use App\Models\User;

final class SubmitStoreApplication
{
    use RecordsApplicationEvidence;

    public function __construct(private RunIdempotently $idempotency) {}

    public function handle(Store $store, User $actor, string $key): Store
    {
        /** @var Store $result */
        $result = $this->idempotency->model($actor, 'store-application.submit', $key, ['store_id' => $store->id], function () use ($store, $actor): Store {
            $locked = Store::query()->lockForUpdate()->findOrFail($store->id);
            if ($locked->application_status === StoreApplicationStatus::PendingReview) {
                return $locked;
            }

            $present = $locked->documents()
                ->where('review_status', '!=', DocumentReviewStatus::Rejected->value)
                ->get(['document_type'])
                ->map(fn ($document): string => $document->document_type->value)
                ->all();
            $missing = array_values(array_diff(array_column(DocumentType::cases(), 'value'), $present));
            if ($missing !== []) {
                throw new BusinessRuleException('STORE_APPLICATION_DOCUMENTS_INCOMPLETE', 'All required application documents must be uploaded before submission. Missing: '.implode(', ', $missing).'.');
            }

            $from = $locked->application_status->value;
            $locked->update([
                'application_status' => StoreApplicationStatus::PendingReview,
                'submitted_at' => now(),
                'review_reason' => null,
            ]);
            $this->history($locked, $actor, $from, StoreApplicationStatus::PendingReview->value);
            $this->audit($locked, $actor, 'store_application.submitted');

            return $locked;
        });

        return $result->load(['documents.file', 'statusHistories']);
    }
}
