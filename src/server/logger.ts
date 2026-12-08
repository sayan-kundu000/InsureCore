import crypto from "node:crypto";

export interface MetricsSnapshot {
  requestsTotal: number;
  authFailuresTotal: number;
  quotesCalculatedTotal: number;
  claimsSubmittedTotal: number;
  claimsSettledTotal: number;
  duplicateSettlementBlockedTotal: number;
  webhookVerifiedTotal: number;
  webhookRejectedTotal: number;
}

const metrics: MetricsSnapshot = {
  requestsTotal: 0,
  authFailuresTotal: 0,
  quotesCalculatedTotal: 0,
  claimsSubmittedTotal: 0,
  claimsSettledTotal: 0,
  duplicateSettlementBlockedTotal: 0,
  webhookVerifiedTotal: 0,
  webhookRejectedTotal: 0
};

export function incrementMetric(key: keyof MetricsSnapshot, by = 1): void {
  metrics[key] += by;
}

export function getMetrics(): MetricsSnapshot {
  return { ...metrics };
}

export function createCorrelationId(existing?: string | null): string {
  if (existing && existing.trim().length > 0) return existing.trim().slice(0, 64);
  return `req_${crypto.randomBytes(6).toString("hex")}`;
}

export function logStructured(
  level: "info" | "warn" | "error",
  event: string,
  details: Record<string, unknown> = {}
): void {
  const safeDetails: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(details)) {
    const lk = k.toLowerCase();
    if (lk.includes("password") || lk.includes("secret") || lk.includes("token") || lk.includes("authorization")) {
      safeDetails[k] = "[REDACTED]";
    } else {
      safeDetails[k] = v;
    }
  }
  const entry = {
    ts: new Date().toISOString(),
    level,
    service: "insurecore-api",
    event,
    ...safeDetails
  };
  if (process.env.NODE_ENV !== "test") {
    console.log(JSON.stringify(entry));
  }
}
