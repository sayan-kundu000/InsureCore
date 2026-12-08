import { NextRequest } from "next/server";
import { authenticateRequest, jsonOk } from "@/server/http";
import { getAnalyticsSummary } from "@/server/store";

export async function GET(req: NextRequest) {
  const auth = authenticateRequest(req, ["underwriter", "claims_officer", "finance_officer", "admin"]);
  if (auth.error || !auth.ctx) return auth.error!;
  const report = getAnalyticsSummary();
  return jsonOk({ report }, 200, auth.correlationId);
}
