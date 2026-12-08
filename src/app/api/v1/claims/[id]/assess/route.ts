import { NextRequest } from "next/server";
import { assessClaimSchema } from "@/lib/schemas";
import { authenticateRequest, jsonError, jsonOk } from "@/server/http";
import { assessClaimDecision } from "@/server/store";

export async function POST(req: NextRequest, context: { params: { id: string } }) {
  const auth = authenticateRequest(req, ["claims_officer", "underwriter", "admin"]);
  if (auth.error || !auth.ctx) return auth.error!;
  try {
    const body = await req.json();
    const parsed = assessClaimSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "Invalid assessment input", 400, auth.correlationId, "VALIDATION_ERROR");
    }
    const result = assessClaimDecision({
      actor: auth.ctx.user,
      claimId: context.params.id,
      ...parsed.data,
      correlationId: auth.correlationId
    });
    return jsonOk(result, 200, auth.correlationId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Assessment error";
    const status = msg.startsWith("CONFLICT") ? 409 : msg.startsWith("MISSING") || msg.startsWith("RULE") ? 422 : 400;
    return jsonError(msg, status, auth.correlationId, "ASSESSMENT_ERROR");
  }
}
