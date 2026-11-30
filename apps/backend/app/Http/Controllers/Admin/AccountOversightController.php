<?php

namespace App\Http\Controllers\Admin;

use App\Enums\UserRole;
use App\Exceptions\BusinessRuleException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AccountIndexRequest;
use App\Http\Requests\Admin\AdminReasonRequest;
use App\Http\Requests\Admin\EditAccountProfileRequest;
use App\Http\Resources\AdminAccountResource;
use App\Models\User;
use App\Services\Admin\AccountOversightService;
use App\Services\Admin\AdminExports;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response as ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class AccountOversightController extends Controller
{
    public function __construct(private AccountOversightService $service) {}

    public function index(AccountIndexRequest $request): AnonymousResourceCollection
    {
        return AdminAccountResource::collection($this->service->filtered($request->validated())->paginate($request->integer('per_page', 15)));
    }

    /**
     * How many accounts each filter holds, for the filter tags. `cod_overdue.amount` is everything overdue.
     *
     * @response array{data: array{all: int, active: int, not_verified: int, deactivated: int, cod_overdue: array{count: int, amount: string}}}
     */
    public function counts(Request $request): JsonResponse
    {
        $request->validate(['role' => ['sometimes', Rule::enum(UserRole::class)]]);

        return response()->json(['data' => $this->service->counts($request->query('role'))]);
    }

    /** The same rows as the list (same role, filter, search and sort; `ids` narrows it to picked rows), as a styled Excel download. */
    #[ApiResponse(200, 'Excel sheet of the filtered accounts.', mediaType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', format: 'binary')]
    public function export(AccountIndexRequest $request, AdminExports $exports): BinaryFileResponse
    {
        $path = tempnam(sys_get_temp_dir(), 'accounts');
        $title = $request->validated('role') === 'shopper' ? 'AbotSari online shoppers' : 'AbotSari accounts';
        $exports->accounts($this->service->filtered($request->validated(), $request->ids()), $title, $path);

        return response()->download($path, ($request->validated('role') === 'shopper' ? 'shoppers-' : 'accounts-').now('Asia/Manila')->toDateString().'.xlsx', [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ])->deleteFileAfterSend();
    }

    public function show(User $account): AdminAccountResource
    {
        return $this->detailed($this->service->load($account));
    }

    /** Corrects a shopper's name or mobile number. The shopper is emailed that their profile changed. */
    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this change.', required: true, type: 'string', infer: false)]
    public function update(EditAccountProfileRequest $request, User $account): AdminAccountResource
    {
        return $this->detailed($this->service->updateProfile($request->user(), $account, $request->fields(), $request->validated('reason'), $request->idempotencyKey()));
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this state change.', required: true, type: 'string', infer: false)]
    #[ApiResponse(
        status: 409,
        description: 'Something still needs the account. `reasons` names each blocker: non_terminal_bookings, held_parcels, unpaid_payments or deferred_cod for a shopper; active_bookings, held_parcels, payment_reviews, deferred_cod, credit_purchases or pending_application for a store owner.',
        type: 'array{message: string, errors: array{domain: list<string>, reasons: list<string>}}',
        examples: [['message' => 'This account has active operational or payment obligations.', 'errors' => ['domain' => ['ACCOUNT_HAS_ACTIVE_OBLIGATIONS'], 'reasons' => ['deferred_cod']]]],
    )]
    public function deactivate(AdminReasonRequest $request, User $account): AdminAccountResource|JsonResponse
    {
        try {
            return $this->detailed($this->service->deactivate($request->user(), $account, $request->validated('reason'), $request->idempotencyKey()));
        } catch (BusinessRuleException $exception) {
            if ($exception->errorCode !== 'ACCOUNT_HAS_ACTIVE_OBLIGATIONS') {
                throw $exception;
            }
            // The reasons are fixed strings from DeactivationGuard; the console turns each into a line of copy.
            $payload = $exception->payload();
            $payload['errors']['reasons'] = $exception->metadata['reasons'] ?? [];

            return response()->json($payload, 409);
        }
    }

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this state change.', required: true, type: 'string', infer: false)]
    public function reactivate(AdminReasonRequest $request, User $account): AdminAccountResource
    {
        return $this->detailed($this->service->reactivate($request->user(), $account, $request->validated('reason'), $request->idempotencyKey()));
    }

    private function detailed(User $account): AdminAccountResource
    {
        return (new AdminAccountResource($account))->withDetail([
            'activity' => $this->service->activity($account),
            'profile_edits' => $this->service->profileEdits($account),
        ]);
    }
}
