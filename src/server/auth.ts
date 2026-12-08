import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import type { Claim, Policy, User, UserRole } from "@/lib/types";

const JWT_SECRET = process.env.JWT_SECRET || "insurecore-dev-jwt-secret-change-me";
const JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || "insurecore-dev-refresh-secret-change-me";

const revokedTokenIds = new Set<string>();

export interface AuthTokenPayload {
  sub: string;
  role: UserRole;
  email: string;
  jti: string;
  type: "access" | "refresh";
}

export function signTokenPair(user: User): {
  accessToken: string;
  refreshToken: string;
  jti: string;
} {
  const jti = crypto.randomBytes(12).toString("hex");
  const accessToken = jwt.sign(
    { sub: user.id, role: user.role, email: user.email, jti, type: "access" },
    JWT_SECRET,
    { expiresIn: "2h" }
  );
  const refreshToken = jwt.sign(
    { sub: user.id, role: user.role, email: user.email, jti, type: "refresh" },
    JWT_REFRESH_SECRET,
    { expiresIn: "7d" }
  );
  return { accessToken, refreshToken, jti };
}

export function verifyAccessToken(token: string): AuthTokenPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthTokenPayload;
    if (decoded.type !== "access" || revokedTokenIds.has(decoded.jti)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function verifyRefreshToken(token: string): AuthTokenPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_REFRESH_SECRET) as AuthTokenPayload;
    if (decoded.type !== "refresh" || revokedTokenIds.has(decoded.jti)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function revokeTokenId(jti: string): void {
  revokedTokenIds.add(jti);
}

export function hasRole(actorRole: UserRole, allowed: UserRole[]): boolean {
  return allowed.includes(actorRole);
}

export function canAccessPolicy(actor: User, policy: Policy): boolean {
  if (actor.role === "admin" || actor.role === "underwriter" || actor.role === "claims_officer" || actor.role === "finance_officer") {
    return true;
  }
  if (actor.role === "agent") {
    return !policy.agentId || policy.agentId === actor.id;
  }
  return policy.policyholderId === actor.id;
}

export function canAccessClaim(actor: User, claim: Claim): boolean {
  if (actor.role === "admin" || actor.role === "claims_officer" || actor.role === "finance_officer" || actor.role === "underwriter") {
    return true;
  }
  if (actor.role === "agent") {
    return false; // Agents manage quotes/policies, not claim evidence/medical details
  }
  return claim.claimantId === actor.id;
}

export function canAccessEvidence(actor: User, claim: Claim): boolean {
  if (actor.role === "admin" || actor.role === "claims_officer") {
    return true;
  }
  if (actor.role === "policyholder") {
    return claim.claimantId === actor.id;
  }
  return false;
}
