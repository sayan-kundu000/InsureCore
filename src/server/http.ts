import { NextRequest, NextResponse } from "next/server";
import type { User, UserRole } from "@/lib/types";
import { hasRole, verifyAccessToken } from "./auth";
import { createCorrelationId, incrementMetric, logStructured } from "./logger";
import { loadState } from "./store";

export interface RequestContext {
  user: User;
  jti: string;
  correlationId: string;
}

export function jsonError(
  message: string,
  status: number,
  correlationId: string,
  code = "BAD_REQUEST"
): NextResponse {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        correlationId
      }
    },
    { status, headers: { "x-correlation-id": correlationId } }
  );
}

export function jsonOk<T>(data: T, status = 200, correlationId?: string): NextResponse {
  const headers: Record<string, string> = {};
  if (correlationId) headers["x-correlation-id"] = correlationId;
  return NextResponse.json(data, { status, headers });
}

export function authenticateRequest(
  req: NextRequest,
  allowedRoles?: UserRole[]
): { ctx?: RequestContext; error?: NextResponse; correlationId: string } {
  const correlationId = createCorrelationId(req.headers.get("x-correlation-id"));
  incrementMetric("requestsTotal");

  const authHeader = req.headers.get("authorization");
  const cookieToken = req.cookies.get("insurecore_token")?.value;
  const rawToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : cookieToken;

  if (!rawToken) {
    incrementMetric("authFailuresTotal");
    return {
      correlationId,
      error: jsonError("Authentication token is required", 401, correlationId, "UNAUTHORIZED")
    };
  }

  const payload = verifyAccessToken(rawToken);
  if (!payload) {
    incrementMetric("authFailuresTotal");
    return {
      correlationId,
      error: jsonError("Invalid or expired authentication token", 401, correlationId, "UNAUTHORIZED")
    };
  }

  const state = loadState();
  const user = state.users.find((u) => u.id === payload.sub);
  if (!user) {
    incrementMetric("authFailuresTotal");
    return {
      correlationId,
      error: jsonError("User account not found", 401, correlationId, "UNAUTHORIZED")
    };
  }

  if (allowedRoles && !hasRole(user.role, allowedRoles)) {
    logStructured("warn", "rbac_denied", {
      correlationId,
      actorId: user.id,
      role: user.role,
      required: allowedRoles
    });
    return {
      correlationId,
      error: jsonError(
        `Role '${user.role}' is not authorized for this action`,
        403,
        correlationId,
        "FORBIDDEN"
      )
    };
  }

  return {
    correlationId,
    ctx: { user, jti: payload.jti, correlationId }
  };
}
