import { NextRequest } from "next/server";
import { renewalSchema } from "@/lib/schemas";
import { canAccessPolicy } from "@/server/auth";
import { authenticateRequest, jsonError, jsonOk } from "@/server/http";
import { handlePolicyRenewal, loadState } from "@/server/store";

export async function POST(req: NextRequest, context: { params: { id: string } }) {
  const auth = authenticateRequest(req, ["policyholder", "agent", "underwriter", "admin"]);
  if (auth.error || !auth.ctx) return auth.error!;
  const state = loadState();
  const policy = state.policies.find((p) => p.id === context.params.id);
  if (!policy) return jsonError("Policy not found", 404, auth.correlationId, "NOT_FOUND");
  if (!canAccessPolicy(auth.ctx.user, policy)) {
    return jsonError("Forbidden policy access", 403, auth.correlationId, "FORBIDDEN");
  }

  try {
    const body = await req.json();
    const parsed = renewalSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "Invalid renewal request", 400, auth.correlationId, "VALIDATION_ERROR");
    }
    if (parsed.data.action === "offer" && auth.ctx.user.role === "policyholder") {
      return jsonError("Only agent, underwriter, or admin can offer renewals", 403, auth.correlationId, "FORBIDDEN");
    }
    const renewal = handlePolicyRenewal({
      actor: auth.ctx.user,
      policyId: policy.id,
      ...parsed.data,
      correlationId: auth.correlationId
    });
    return jsonOk({ renewal }, 200, auth.correlationId);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Renewal error";
    return jsonError(message, 400, auth.correlationId, "RENEWAL_ERROR");
  }
}
