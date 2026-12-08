import { NextRequest } from "next/server";
import { createClaimSchema } from "@/lib/schemas";
import { canAccessClaim } from "@/server/auth";
import { authenticateRequest, jsonError, jsonOk } from "@/server/http";
import { loadState, submitClaimRecord } from "@/server/store";

export async function GET(req: NextRequest) {
  const auth = authenticateRequest(req);
  if (auth.error || !auth.ctx) return auth.error!;
  const state = loadState();
  const { user } = auth.ctx;
  const page = Math.max(1, Number(req.nextUrl.searchParams.get("page") ?? "1"));
  const limit = Math.min(50, Math.max(1, Number(req.nextUrl.searchParams.get("limit") ?? "25")));

  const visibleClaims = state.claims.filter((c) => canAccessClaim(user, c));
  const paged = visibleClaims.slice((page - 1) * limit, page * limit);
  const visibleIds = new Set(paged.map((c) => c.id));

  return jsonOk(
    {
      claims: paged,
      evidence: state.evidence.filter((e) => visibleIds.has(e.claimId)),
      assessments: state.assessments.filter((a) => visibleIds.has(a.claimId)),
      appeals: state.appeals.filter((a) => visibleIds.has(a.claimId)),
      settlements: state.settlements.filter((s) => visibleIds.has(s.claimId)),
      pagination: { page, limit, total: visibleClaims.length }
    },
    200,
    auth.correlationId
  );
}

export async function POST(req: NextRequest) {
  const auth = authenticateRequest(req, ["policyholder", "agent", "claims_officer", "admin"]);
  if (auth.error || !auth.ctx) return auth.error!;
  try {
    const body = await req.json();
    const parsed = createClaimSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "Invalid claim input", 400, auth.correlationId, "VALIDATION_ERROR");
    }
    const headerIdem = req.headers.get("x-idempotency-key") ?? undefined;
    const result = submitClaimRecord({
      actor: auth.ctx.user,
      ...parsed.data,
      idempotencyKey: parsed.data.idempotencyKey ?? headerIdem,
      correlationId: auth.correlationId
    });
    return jsonOk(result, result.deduplicated ? 200 : 201, auth.correlationId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to submit claim";
    const status = msg.startsWith("FORBIDDEN") ? 403 : msg.startsWith("DUPLICATE") ? 409 : 400;
    return jsonError(msg, status, auth.correlationId, status === 409 ? "DUPLICATE_CLAIM" : "CLAIM_ERROR");
  }
}
