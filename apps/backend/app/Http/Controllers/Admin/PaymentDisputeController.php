<?php

namespace App\Http\Controllers\Admin;

use App\Actions\Payment\ResolvePaymentDispute;
use App\Enums\DisputeResolutionDisposition;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ResolvePaymentDisputeRequest;
use App\Http\Resources\PaymentDisputeResource;
use App\Models\PaymentAdjustmentEvidence;
use App\Models\PaymentDispute;
use App\Models\PaymentDisputeEvidence;
use App\Services\Files\PrivateFileResponse;
use Dedoc\Scramble\Attributes\HeaderParameter;
use Dedoc\Scramble\Attributes\Response as ApiResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class PaymentDisputeController extends Controller
{
    public function __construct(private PrivateFileResponse $files) {}

    #[HeaderParameter('Idempotency-Key', 'Unique key for safely replaying this dispute resolution.', required: true, type: 'string', infer: false)]
    public function resolve(ResolvePaymentDisputeRequest $request, int $dispute, ResolvePaymentDispute $action): PaymentDisputeResource
    {
        $record = PaymentDispute::query()->findOrFail($dispute);

        return new PaymentDisputeResource($action->handle(
            $request->user(), $record,
            DisputeResolutionDisposition::from($request->string('disposition')->toString()),
            $request->string('resolution_notes')->toString(), $request->idempotencyKey(),
        ));
    }

    #[ApiResponse(200, 'Administrator-only private dispute-evidence stream.', mediaType: 'application/octet-stream', format: 'binary')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function evidence(Request $request, int $dispute, int $evidence): StreamedResponse
    {
        $item = PaymentDisputeEvidence::query()->where('payment_dispute_id', $dispute)->with('privateFile')->findOrFail($evidence);
        $file = $item->privateFile;

        return $this->files->inline($file);
    }

    #[ApiResponse(200, 'Administrator-only private adjustment-evidence stream.', mediaType: 'application/octet-stream', format: 'binary')]
    #[ApiResponse(503, 'Private-file service temporarily unavailable.')]
    public function adjustmentEvidence(Request $request, int $adjustment, int $evidence): StreamedResponse
    {
        $item = PaymentAdjustmentEvidence::query()->where('payment_adjustment_id', $adjustment)->with('privateFile')->findOrFail($evidence);
        $file = $item->privateFile;

        return $this->files->inline($file);
    }
}
