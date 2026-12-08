import { NextRequest } from "next/server";
import { canAccessClaim, canAccessEvidence } from "@/server/auth";
import { authenticateRequest, jsonError, jsonOk } from "@/server/http";
import { loadState } from "@/server/store";

export async function GET(req: NextRequest, context: { params: { id: string } }) {
  const auth = authenticateRequest(req);
  if (auth.error || !auth.ctx) return auth.error!;
  const state = loadState();
  const claim = state.claims.find((c) => c.id === context.params.id);
  if (!claim) return jsonError("Claim not found", 404, auth.correlationId, "NOT_FOUND");
  if (!canAccessClaim(auth.ctx.user, claim)) {
    return jsonError("Forbidden claim access", 403, auth.correlationId, "FORBIDDEN");
  }

  const evidence = canAccessEvidence(auth.ctx.user, claim)
    ? state.evidence.filter((e) => e.claimId === claim.id)
    : [];

  return jsonOk(
    {
      claim,
      evidence,
      assessments: state.assessments.filter((a) => a.claimId === claim.id),
      appeals: state.appeals.filter((a) => a.claimId === claim.id),
      settlement: state.settlements.find((s) => s.claimId === claim.id) ?? null
    },
    200,
    auth.correlationId
  );
}
