import { NextRequest, NextResponse } from "next/server";
import { loginSchema } from "@/lib/schemas";
import { signTokenPair } from "@/server/auth";
import { createCorrelationId } from "@/server/logger";
import { jsonError } from "@/server/http";
import { appendAudit, loadState, saveState } from "@/server/store";

export async function POST(req: NextRequest) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Invalid login payload", 400, correlationId, "VALIDATION_ERROR");
    }

    const state = loadState();
    const user = parsed.data.demoRole
      ? state.users.find((u) => u.role === parsed.data.demoRole)
      : state.users.find((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase());

    if (!user) {
      return jsonError("Invalid credentials", 401, correlationId, "UNAUTHORIZED");
    }

    const tokens = signTokenPair(user);
    appendAudit(state, {
      correlationId,
      actorId: user.id,
      actorRole: user.role,
      action: "USER_LOGGED_IN",
      resourceType: "user",
      resourceId: user.id,
      metadata: { role: user.role }
    });
    saveState(state);

    const res = NextResponse.json(
      {
        user,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        correlationId
      },
      { status: 200 }
    );
    res.cookies.set("insurecore_token", tokens.accessToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 7200
    });
    return res;
  } catch {
    return jsonError("Malformed JSON request", 400, correlationId, "BAD_REQUEST");
  }
}
