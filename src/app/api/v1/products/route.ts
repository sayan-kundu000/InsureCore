import { NextRequest } from "next/server";
import { jsonOk } from "@/server/http";
import { loadState } from "@/server/store";

export async function GET(req: NextRequest) {
  const state = loadState();
  return jsonOk({ products: state.products }, 200, req.headers.get("x-correlation-id") ?? undefined);
}
