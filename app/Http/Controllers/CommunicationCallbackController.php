<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Domains\Communications\Enums\CommunicationDeliveryStatus;
use App\Models\CommunicationDeliveryAttempt;
use App\Models\CommunicationDeliveryRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

/**
 * Provider callback ingress (signature verification hooks reserved for live providers).
 */
final class CommunicationCallbackController extends Controller
{
    public function handle(Request $request, string $provider): JsonResponse
    {
        $reference = (string) $request->input('provider_reference', '');
        $status = (string) $request->input('status', CommunicationDeliveryStatus::Delivered->value);

        if ($reference === '') {
            return response()->json(['accepted' => false], 422);
        }

        $attempt = CommunicationDeliveryAttempt::query()
            ->where('provider_reference', $reference)
            ->latest('attempted_at')
            ->first();

        if ($attempt === null) {
            Log::warning('communication.callback.unmatched', ['provider' => $provider, 'reference' => $reference]);

            return response()->json(['accepted' => true, 'matched' => false]);
        }

        $delivery = CommunicationDeliveryRequest::query()->find($attempt->delivery_request_id);
        if ($delivery === null) {
            return response()->json(['accepted' => true, 'matched' => false]);
        }

        if ($delivery->status === CommunicationDeliveryStatus::Delivered->value) {
            return response()->json(['accepted' => true, 'duplicate' => true]);
        }

        $delivery->update([
            'status' => $status,
            'completed_at' => now(),
        ]);

        return response()->json(['accepted' => true, 'matched' => true]);
    }
}
