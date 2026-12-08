import { NextRequest } from "next/server";
import { uploadEvidenceSchema } from "@/lib/schemas";
import { canAccessEvidence } from "@/server/auth";
import { authenticateRequest, jsonError, jsonOk } from "@/server/http";
import { attachEvidenceToClaim, loadState } from "@/server/store";

export async function GET(req: NextRequest, context: { params: { id: string } }) {
  const auth = authenticateRequest(req);
  if (auth.error || !auth.ctx) return auth.error!;
  const state = loadState();
  const claim = state.claims.find((c) => c.id === context.params.id);
  if (!claim) return jsonError("Claim not found", 404, auth.correlationId, "NOT_FOUND");
  if (!canAccessEvidence(auth.ctx.user, claim)) {
    return jsonError("Forbidden document access", 403, auth.correlationId, "FORBIDDEN");
  }
  return jsonOk({ evidence: state.evidence.filter((e) => e.claimId === claim.id) }, 200, auth.correlationId);
}

export async function POST(req: NextRequest, context: { params: { id: string } }) {
  const auth = authenticateRequest(req, ["policyholder", "claims_officer", "admin"]);
  if (auth.error || !auth.ctx) return auth.error!;
  try {
    const body = await req.json();
    const parsed = uploadEvidenceSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "Invalid document metadata", 400, auth.correlationId, "VALIDATION_ERROR");
    }
    const result = attachEvidenceToClaim({
      actor: auth.ctx.user,
      claimId: context.params.id,
      ...parsed.data,
      correlationId: auth.correlationId
    });
    return jsonOk(result, 201, auth.correlationId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to attach evidence";
    return jsonError(msg, msg.startsWith("FORBIDDEN") ? 403 : 400, auth.correlationId, "EVIDENCE_ERROR");
  }
}
