import { NextRequest } from "next/server";
import { getMetrics } from "@/server/logger";
import { jsonOk } from "@/server/http";
import { loadState } from "@/server/store";

export async function GET(req: NextRequest) {
  const state = loadState();
  return jsonOk(
    {
      status: "healthy",
      service: "insurecore-web",
      timestamp: new Date().toISOString(),
      databaseMode: process.env.DATABASE_URL ? "postgresql" : "seeded-serverless-store",
      counts: {
        products: state.products.length,
        policies: state.policies.length,
        claims: state.claims.length,
        settlements: state.settlements.length
      },
      metrics: getMetrics()
    },
    200,
    req.headers.get("x-correlation-id") ?? undefined
  );
}
