import { NextRequest } from "next/server";
import { authenticateRequest, jsonOk } from "@/server/http";
import { resetState } from "@/server/store";

export async function POST(req: NextRequest) {
  const auth = authenticateRequest(req, ["admin"]);
  if (auth.error || !auth.ctx) return auth.error!;
  const state = resetState();
  return jsonOk(
    {
      reset: true,
      counts: {
        policies: state.policies.length,
        claims: state.claims.length,
        settlements: state.settlements.length
      }
    },
    200,
    auth.correlationId
  );
}
