import crypto from "node:crypto";
import type { BackgroundJob } from "@/lib/types";

const WEBHOOK_SECRET = process.env.WEBHOOK_HMAC_SECRET || "insurecore-dev-webhook-hmac-secret";

export function signWebhookPayload(payload: unknown): string {
  const raw = typeof payload === "string" ? payload : JSON.stringify(payload);
  return crypto.createHmac("sha256", WEBHOOK_SECRET).update(raw).digest("hex");
}

export function verifyWebhookSignature(payload: unknown, signatureHeader: string | null): boolean {
  if (!signatureHeader) return false;
  const expected = signWebhookPayload(payload);
  const cleaned = signatureHeader.replace(/^sha256=/i, "").trim();
  if (cleaned.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(cleaned), Buffer.from(expected));
}

export interface StoragePresignResult {
  storageKey: string;
  uploadUrl: string;
  checksumSha256: string;
  expiresInSeconds: number;
}

export function generateSandboxStoragePresign(
  claimId: string,
  fileName: string,
  checksumSha256?: string
): StoragePresignResult {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const digest =
    checksumSha256 ||
    crypto.createHash("sha256").update(`${claimId}:${safeName}:${Date.now()}`).digest("hex");
  const storageKey = `claims/${claimId}/${digest.slice(0, 12)}_${safeName}`;
  return {
    storageKey,
    uploadUrl: `https://storage.sandbox.insurecore.local/upload/${storageKey}`,
    checksumSha256: digest,
    expiresInSeconds: 300
  };
}

export function verifyIdentitySandbox(fullName: string, email: string): {
  verified: boolean;
  provider: string;
  referenceId: string;
} {
  const blocked = email.toLowerCase().includes("fraud") || fullName.trim().length < 2;
  return {
    verified: !blocked,
    provider: "identity-sandbox-v1",
    referenceId: `kyc_${crypto.createHash("md5").update(email).digest("hex").slice(0, 10)}`
  };
}

export function dispatchNotificationSandbox(params: {
  recipientEmail: string;
  channel: "email" | "sms";
  subject: string;
  message: string;
}): { delivered: boolean; providerId: string; channel: string } {
  return {
    delivered: true,
    providerId: `msg_${crypto.randomBytes(6).toString("hex")}`,
    channel: params.channel
  };
}

export function createRetryableJob(
  jobType: string,
  idempotencyKey: string,
  payload: Record<string, unknown>
): BackgroundJob {
  return {
    id: `job_${crypto.randomBytes(6).toString("hex")}`,
    jobType,
    idempotencyKey,
    payload,
    status: "completed",
    attempts: 1,
    createdAt: new Date().toISOString()
  };
}
