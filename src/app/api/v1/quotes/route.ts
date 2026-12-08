import { NextRequest } from "next/server";
import { createQuoteSchema } from "@/lib/schemas";
import { authenticateRequest, jsonError, jsonOk } from "@/server/http";
import { createQuoteRecord, loadState } from "@/server/store";

export async function GET(req: NextRequest) {
  const auth = authenticateRequest(req);
  if (auth.error || !auth.ctx) return auth.error!;
  const state = loadState();
  const { user } = auth.ctx;
  const quotes =
    user.role === "policyholder"
      ? state.quotes.filter((q) => q.applicantId === user.id)
      : state.quotes;
  return jsonOk({ quotes }, 200, auth.correlationId);
}

export async function POST(req: NextRequest) {
  const auth = authenticateRequest(req, ["policyholder", "agent", "underwriter", "admin"]);
  if (auth.error || !auth.ctx) return auth.error!;
  try {
    const body = await req.json();
    const parsed = createQuoteSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "Invalid quote input", 400, auth.correlationId, "VALIDATION_ERROR");
    }
    const quote = await createQuoteRecord({
      actor: auth.ctx.user,
      ...parsed.data,
      correlationId: auth.correlationId
    });
    return jsonOk({ quote }, 201, auth.correlationId);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unable to calculate quote";
    return jsonError(message, 400, auth.correlationId, "QUOTE_ERROR");
  }
}
