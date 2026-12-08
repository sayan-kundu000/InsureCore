import { NextRequest, NextResponse } from "next/server";
import { revokeTokenId, signTokenPair, verifyRefreshToken } from "@/server/auth";
import { createCorrelationId } from "@/server/logger";
import { authenticateRequest, jsonError, jsonOk } from "@/server/http";
import { loadState } from "@/server/store";

export async function GET(req: NextRequest) {
  const auth = authenticateRequest(req);
  if (auth.error || !auth.ctx) return auth.error!;
  return jsonOk({ user: auth.ctx.user }, 200, auth.correlationId);
}

export async function POST(req: NextRequest) {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  try {
    const body = (await req.json()) as { refreshToken?: string };
    if (!body.refreshToken) {
      return jsonError("refreshToken is required", 400, correlationId, "VALIDATION_ERROR");
    }
    const verified = verifyRefreshToken(body.refreshToken);
    if (!verified) {
      return jsonError("Refresh token invalid or revoked", 401, correlationId, "UNAUTHORIZED");
    }
    revokeTokenId(verified.jti);
    const user = loadState().users.find((u) => u.id === verified.sub);
    if (!user) {
      return jsonError("User not found", 401, correlationId, "UNAUTHORIZED");
    }
    const nextTokens = signTokenPair(user);
    const res = NextResponse.json({ user, ...nextTokens, correlationId }, { status: 200 });
    res.cookies.set("insurecore_token", nextTokens.accessToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 7200
    });
    return res;
  } catch {
    return jsonError("Malformed request", 400, correlationId, "BAD_REQUEST");
  }
}

export async function DELETE(req: NextRequest) {
  const auth = authenticateRequest(req);
  if (auth.error || !auth.ctx) return auth.error!;
  revokeTokenId(auth.ctx.jti);
  const res = NextResponse.json({ ok: true, revoked: true }, { status: 200 });
  res.cookies.delete("insurecore_token");
  return res;
}
