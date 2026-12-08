import { NextRequest } from "next/server";
import { settleClaimSchema } from "@/lib/schemas";
import { authenticateRequest, jsonError, jsonOk } from "@/server/http";
import { settleClaimTransaction } from "@/server/store";

export async function POST(req: NextRequest, context: { params: { id: string } }) {
  const auth = authenticateRequest(req, ["finance_officer", "admin"]);
  if (auth.error || !auth.ctx) return auth.error!;
  try {
    const body = await req.json().catch(() => ({}));
    const headerKey = req.headers.get("x-idempotency-key");
    const parsed = settleClaimSchema.safeParse({
      idempotencyKey: body?.idempotencyKey ?? headerKey
    });
    if (!parsed.success) {
      return jsonError("idempotencyKey is required for settlement", 400, auth.correlationId, "VALIDATION_ERROR");
    }
    const result = settleClaimTransaction({
      actor: auth.ctx.user,
      claimId: context.params.id,
      idempotencyKey: parsed.data.idempotencyKey,
      correlationId: auth.correlationId
    });
    return jsonOk(result, result.idempotentReplay ? 200 : 201, auth.correlationId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Settlement error";
    const status = msg.startsWith("DUPLICATE") || msg.startsWith("INVALID_STATE") ? 409 : 400;
    return jsonError(msg, status, auth.correlationId, "SETTLEMENT_CONFLICT");
  }
}
