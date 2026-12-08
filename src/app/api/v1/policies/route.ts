import { NextRequest } from "next/server";
import { issuePolicySchema } from "@/lib/schemas";
import { canAccessPolicy } from "@/server/auth";
import { authenticateRequest, jsonError, jsonOk } from "@/server/http";
import { issuePolicyFromQuote, loadState } from "@/server/store";

export async function GET(req: NextRequest) {
  const auth = authenticateRequest(req);
  if (auth.error || !auth.ctx) return auth.error!;
  const state = loadState();
  const { user } = auth.ctx;
  const page = Math.max(1, Number(req.nextUrl.searchParams.get("page") ?? "1"));
  const limit = Math.min(50, Math.max(1, Number(req.nextUrl.searchParams.get("limit") ?? "20")));

  const accessible = state.policies.filter((p) => canAccessPolicy(user, p));
  const items = accessible.slice((page - 1) * limit, page * limit);
  const endorsements = state.endorsements.filter((e) => accessible.some((p) => p.id === e.policyId));
  const renewals = state.renewals.filter((r) => accessible.some((p) => p.id === r.policyId));

  return jsonOk(
    {
      policies: items,
      endorsements,
      renewals,
      pagination: { page, limit, total: accessible.length }
    },
    200,
    auth.correlationId
  );
}

export async function POST(req: NextRequest) {
  const auth = authenticateRequest(req, ["agent", "underwriter", "admin"]);
  if (auth.error || !auth.ctx) return auth.error!;
  try {
    const body = await req.json();
    const parsed = issuePolicySchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "Invalid policy payload", 400, auth.correlationId, "VALIDATION_ERROR");
    }
    const policy = issuePolicyFromQuote({
      actor: auth.ctx.user,
      ...parsed.data,
      correlationId: auth.correlationId
    });
    return jsonOk({ policy }, 201, auth.correlationId);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to issue policy";
    return jsonError(message, 400, auth.correlationId, "POLICY_ISSUE_ERROR");
  }
}
