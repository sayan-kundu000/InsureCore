import { NextRequest } from "next/server";
import { appealClaimSchema, resolveAppealSchema } from "@/lib/schemas";
import { authenticateRequest, jsonError, jsonOk } from "@/server/http";
import { resolveClaimAppeal, submitClaimAppeal } from "@/server/store";

export async function POST(req: NextRequest, context: { params: { id: string } }) {
  const auth = authenticateRequest(req, ["policyholder", "agent", "admin"]);
  if (auth.error || !auth.ctx) return auth.error!;
  try {
    const body = await req.json();
    const parsed = appealClaimSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "Invalid appeal input", 400, auth.correlationId, "VALIDATION_ERROR");
    }
    const result = submitClaimAppeal({
      actor: auth.ctx.user,
      claimId: context.params.id,
      ...parsed.data,
      correlationId: auth.correlationId
    });
    return jsonOk(result, 201, auth.correlationId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Appeal failed";
    return jsonError(msg, msg.startsWith("FORBIDDEN") ? 403 : 400, auth.correlationId, "APPEAL_ERROR");
  }
}

export async function PATCH(req: NextRequest, context: { params: { id: string } }) {
  const auth = authenticateRequest(req, ["claims_officer", "underwriter", "admin"]);
  if (auth.error || !auth.ctx) return auth.error!;
  try {
    const body = await req.json();
    const parsed = resolveAppealSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "Invalid resolution input", 400, auth.correlationId, "VALIDATION_ERROR");
    }
    const result = resolveClaimAppeal({
      actor: auth.ctx.user,
      claimId: context.params.id,
      ...parsed.data,
      correlationId: auth.correlationId
    });
    return jsonOk(result, 200, auth.correlationId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Appeal resolution failed";
    return jsonError(msg, 400, auth.correlationId, "APPEAL_RESOLUTION_ERROR");
  }
}
