import { NextRequest } from "next/server";
import { authenticateRequest, jsonOk } from "@/server/http";
import { loadState } from "@/server/store";

export async function GET(req: NextRequest) {
  const auth = authenticateRequest(req, ["underwriter", "claims_officer", "finance_officer", "admin"]);
  if (auth.error || !auth.ctx) return auth.error!;
  const state = loadState();
  const limit = Math.min(100, Math.max(1, Number(req.nextUrl.searchParams.get("limit") ?? "40")));
  return jsonOk(
    {
      auditLogs: state.auditLogs.slice(0, limit),
      webhookEvents: state.webhookEvents.slice(0, 20),
      jobs: state.jobs.slice(0, 20)
    },
    200,
    auth.correlationId
  );
}
