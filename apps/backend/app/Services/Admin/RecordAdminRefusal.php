<?php

namespace App\Services\Admin;

use App\Enums\UserRole;
use App\Exceptions\BusinessRuleException;
use App\Models\AuditLog;
use App\Models\PaymentDispute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * Writes an audit row when a business rule refuses an administrator's change, so the audit log
 * shows refused attempts beside the ones that went through. Runs from the exception renderer,
 * after the refused transaction has rolled back.
 *
 * A refusal rolls back its idempotency key too, so a retry with the same key is a new attempt
 * and writes its own row.
 */
final class RecordAdminRefusal
{
    /**
     * Controller@method => the action as its success is recorded, so a refusal reads and filters exactly
     * like the change it blocked; the outcome tells them apart. Null: not recorded.
     */
    private const ACTIONS = [
        'StoreApplicationReviewController@approve' => 'store_application.approved',
        'StoreApplicationReviewController@reject' => 'store_application.rejected',
        'StoreApplicationReviewController@requestChanges' => 'store_application.changes_requested',
        'StoreManagementController@update' => 'store.profile_updated',
        'StoreManagementController@adjustCredits' => 'store_credits.adjusted',
        'StoreManagementController@deactivate' => 'store_listing.inactive',
        'StoreManagementController@reactivate' => 'store_listing.active',
        'CreditPurchaseReviewController@confirm' => 'credit_purchase.confirmed',
        'CreditPurchaseReviewController@reject' => 'credit_purchase.rejected',
        'CreditPlanManagementController@store' => 'credit_plan.created',
        'CreditPlanManagementController@update' => 'credit_plan.updated',
        'CreditPlanManagementController@activate' => 'credit_plan.activated',
        'CreditPlanManagementController@deactivate' => 'credit_plan.deactivated',
        'PricingPolicyManagementController@store' => 'pricing_policy.saved',
        'PricingPolicyManagementController@preview' => null,
        'AccountOversightController@update' => 'account.profile_updated',
        'AccountOversightController@deactivate' => 'account.deactivated',
        'AccountOversightController@reactivate' => 'account.reactivated',
        // Routed under an alias; the class itself is Admin\PaymentDisputeController.
        'PaymentDisputeController@resolve' => 'payment.dispute.resolved',
        'AdminAuthController@logout' => null,
        'ReportController@store' => 'report.created',
        'ReportController@update' => 'report.updated',
        'ReportController@destroy' => 'report.deleted',
        'ReportController@generate' => 'report.generated',
        'ReportScheduleController@store' => 'report_schedule.created',
        'ReportScheduleController@update' => 'report_schedule.updated',
        'ReportScheduleController@destroy' => 'report_schedule.deleted',
        'ReportPinController@store' => null,
        'ReportPinController@destroy' => null,
    ];

    public function __invoke(BusinessRuleException $exception, Request $request): void
    {
        $actor = $request->user();
        if (! $request->is('api/v1/admin/*') || $request->isMethodSafe() || $actor?->role !== UserRole::Administrator) {
            return;
        }
        // Idempotency answers are about the request, not the decision; they aren't refusals.
        if (str_starts_with($exception->errorCode, 'IDEMPOTENCY_')) {
            return;
        }

        $handler = class_basename((string) $request->route()?->getActionName());
        $action = array_key_exists($handler, self::ACTIONS) ? self::ACTIONS[$handler] : 'admin.refused';
        if ($action === null) {
            return;
        }

        $subject = collect($request->route()?->parameters() ?? [])->first(fn (mixed $value): bool => $value instanceof Model);
        // The dispute route takes a plain id rather than a bound model.
        if (! $subject && is_numeric($request->route('dispute'))) {
            $subject = PaymentDispute::find((int) $request->route('dispute'));
        }
        $reason = $request->input('reason') ?? $request->input('resolution_notes');
        $requestId = $request->header('X-Request-Id');

        AuditLog::create([
            'actor_user_id' => $actor->id,
            'subject_type' => $subject ? $subject::class : null,
            'subject_id' => $subject?->getKey(),
            'action' => $action,
            'outcome' => 'refused',
            // The column is a uuid; anything else is dropped rather than failing the insert.
            'request_id' => is_string($requestId) && Str::isUuid($requestId) ? $requestId : null,
            'metadata' => array_filter([
                'code' => $exception->errorCode,
                'message' => $exception->getMessage(),
                'reason' => is_string($reason) ? Str::limit(trim($reason), 1000) : null,
            ]),
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'occurred_at' => now(),
        ]);
    }
}
