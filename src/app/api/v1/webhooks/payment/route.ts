import { NextRequest } from "next/server";
import { webhookPaymentSchema } from "@/lib/schemas";
import { signWebhookPayload } from "@/server/integrations";
import { createCorrelationId } from "@/server/logger";
import { authenticateRequest, jsonError, jsonOk } from "@/server/http";
import { processPaymentWebhook } from "@/server/store";

export async function POST(req: NextRequest) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  try {
    const body = await req.json();
    const parsed = webhookPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Invalid webhook payload", 400, correlationId, "VALIDATION_ERROR");
    }
    const sigHeader = req.headers.get("x-insurecore-signature");
    const result = processPaymentWebhook({
      payload: parsed.data,
      signatureHeader: sigHeader,
      correlationId
    });
    return jsonOk(result, result.deduplicated ? 200 : 202, correlationId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Webhook verification failed";
    return jsonError(msg, msg.startsWith("INVALID_SIGNATURE") ? 401 : 400, correlationId, "WEBHOOK_ERROR");
  }
}

export async function PUT(req: NextRequest) {
  const auth = authenticateRequest(req, ["finance_officer", "admin"]);
  if (auth.error || !auth.ctx) return auth.error!;
  try {
    const body = await req.json();
    const parsed = webhookPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Invalid payload for sandbox webhook test", 400, auth.correlationId, "VALIDATION_ERROR");
    }
    const signature = signWebhookPayload(parsed.data);
    const result = processPaymentWebhook({
      payload: parsed.data,
      signatureHeader: signature,
      correlationId: auth.correlationId
    });
    return jsonOk({ ...result, signature }, 200, auth.correlationId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Webhook test failed";
    return jsonError(msg, 400, auth.correlationId, "WEBHOOK_ERROR");
  }
}
