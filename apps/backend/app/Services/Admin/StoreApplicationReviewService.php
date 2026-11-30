<?php

namespace App\Services\Admin;

use App\Actions\Support\RunIdempotently;
use App\Enums\CreditLedgerEntryType;
use App\Enums\DocumentReviewStatus;
use App\Enums\DocumentType;
use App\Enums\StoreApplicationStatus;
use App\Enums\StoreListingStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\AdministratorProfile;
use App\Models\PricingPolicy;
use App\Models\Store;
use App\Models\StoreCreditLedgerEntry;

final class StoreApplicationReviewService
{
    public function __construct(
        private readonly RunIdempotently $idempotency,
        private readonly AdminActivityRecorder $activity,
    ) {}

    public function approve(AdministratorProfile $administrator, Store $store, array $documentIds, string $key): Store
    {
        /** @var Store $result */
        $result = $this->idempotency->model($administrator->user, 'admin.store-application.approve', $key, [
            'store_id' => $store->id, 'document_ids' => array_values($documentIds),
        ], function () use ($administrator, $store, $documentIds): Store {
            $locked = Store::query()->with(['documents', 'owner.user'])->lockForUpdate()->findOrFail($store->id);
            $this->assertPending($locked);
            $selected = $locked->documents->whereIn('id', $documentIds);
            if ($selected->count() !== count(array_unique($documentIds))) {
                throw new BusinessRuleException('STORE_DOCUMENT_OWNERSHIP_MISMATCH', 'Every reviewed document must belong to this application.', 422);
            }
            $selected->each->update([
                'review_status' => DocumentReviewStatus::Approved,
                'reviewed_by_administrator_profile_id' => $administrator->id,
                'review_reason' => null,
                'reviewed_at' => now(),
            ]);
            $current = $locked->documents()->get();
            $required = array_column(DocumentType::cases(), 'value');
            $approvedTypes = $current->filter(fn ($document) => $document->review_status === DocumentReviewStatus::Approved && (! $document->expires_on || $document->expires_on->isFuture()))
                ->map(fn ($document) => $document->document_type->value)->unique()->values()->all();
            if (array_diff($required, $approvedTypes) !== []) {
                throw new BusinessRuleException('STORE_APPLICATION_NOT_APPROVABLE', 'All mandatory documents must be present, unexpired, and approved.', 409);
            }
            $from = $locked->application_status->value;
            $fromListing = $locked->listing_status;
            // Approval lists the store; setup_completed_at still keeps it off the shopper map until the owner opens it.
            $locked->update([
                'application_status' => StoreApplicationStatus::Approved,
                'listing_status' => StoreListingStatus::Active,
                'reviewed_by_administrator_profile_id' => $administrator->id,
                'review_reason' => null,
                'reviewed_at' => now(),
            ]);
            $this->grantWelcomeCredits($locked, $administrator);
            $this->activity->storeStatus($locked, $administrator->user, 'application', $from, 'approved', 'Application approved.');
            if ($fromListing !== StoreListingStatus::Active) {
                $this->activity->storeStatus($locked, $administrator->user, 'listing', $fromListing->value, StoreListingStatus::Active->value, 'Listed on approval.');
            }
            $this->activity->audit($administrator->user, $locked, 'store_application.approved');
            $this->activity->notify($locked->owner->user, 'store_application.approved', 'Store application approved', 'Your store application was approved. Finish setting up your store to appear on the shopper map.', ['store_id' => $locked->id]);

            return $locked;
        });

        return $this->load($result);
    }

    /**
     * Once per store, in the approval transaction. The unique source key makes a second grant
     * impossible even outside the idempotent replay. A plain policy read is enough: any version
     * committed before this point is a valid "policy in force", and not taking the policy anchor
     * keeps the approval path's lock order unchanged.
     */
    private function grantWelcomeCredits(Store $store, AdministratorProfile $administrator): void
    {
        $policy = PricingPolicy::current();
        if ($policy->welcome_credits <= 0) {
            return;
        }

        StoreCreditLedgerEntry::firstOrCreate(['source_key' => "welcome-grant:{$store->id}"], [
            'store_id' => $store->id,
            'actor_user_id' => $administrator->user_id,
            'entry_type' => CreditLedgerEntryType::WelcomeCredit,
            'delta' => $policy->welcome_credits,
            'metadata' => ['policy_version' => $policy->version],
            'occurred_at' => now(),
        ]);
    }

    public function reject(AdministratorProfile $administrator, Store $store, string $reason, string $key): Store
    {
        return $this->decide($administrator, $store, StoreApplicationStatus::Rejected, $reason, [], $key);
    }

    public function requestChanges(AdministratorProfile $administrator, Store $store, string $reason, array $documentIds, string $key): Store
    {
        return $this->decide($administrator, $store, StoreApplicationStatus::ChangesRequested, $reason, $documentIds, $key);
    }

    private function decide(AdministratorProfile $administrator, Store $store, StoreApplicationStatus $status, string $reason, array $documentIds, string $key): Store
    {
        /** @var Store $result */
        $result = $this->idempotency->model($administrator->user, "admin.store-application.{$status->value}", $key, [
            'store_id' => $store->id, 'reason' => $reason, 'document_ids' => array_values($documentIds),
        ], function () use ($administrator, $store, $status, $reason, $documentIds): Store {
            $locked = Store::query()->with(['documents', 'owner.user'])->lockForUpdate()->findOrFail($store->id);
            $this->assertPending($locked);
            if ($status === StoreApplicationStatus::ChangesRequested) {
                $selected = $locked->documents->whereIn('id', $documentIds);
                if ($selected->count() !== count(array_unique($documentIds))) {
                    throw new BusinessRuleException('STORE_DOCUMENT_OWNERSHIP_MISMATCH', 'Every selected document must belong to this application.', 422);
                }
                $selected->each->update([
                    'review_status' => DocumentReviewStatus::Rejected,
                    'reviewed_by_administrator_profile_id' => $administrator->id,
                    'review_reason' => $reason,
                    'reviewed_at' => now(),
                ]);
            }
            $from = $locked->application_status->value;
            $locked->update([
                'application_status' => $status,
                'reviewed_by_administrator_profile_id' => $administrator->id,
                'review_reason' => $reason,
                'reviewed_at' => now(),
            ]);
            $action = "store_application.{$status->value}";
            $statusPhrase = $status === StoreApplicationStatus::ChangesRequested ? 'changes requested' : $status->value;
            $this->activity->storeStatus($locked, $administrator->user, 'application', $from, $status->value, $reason);
            $this->activity->audit($administrator->user, $locked, $action, ['document_ids' => $documentIds]);
            $this->activity->notify($locked->owner->user, $action, 'Store application update', "Your store application was {$statusPhrase}: {$reason}", ['store_id' => $locked->id]);

            return $locked;
        });

        return $this->load($result);
    }

    private function assertPending(Store $store): void
    {
        if ($store->application_status !== StoreApplicationStatus::PendingReview) {
            throw new BusinessRuleException('STORE_APPLICATION_INVALID_TRANSITION', 'Only a pending application may be reviewed.', 409);
        }
    }

    private function load(Store $store): Store
    {
        return Store::query()->with(['owner.user', 'documents.file', 'statusHistories.actor'])->findOrFail($store->id);
    }
}
