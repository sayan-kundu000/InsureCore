import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4).optional(),
  demoRole: z
    .enum(["policyholder", "agent", "underwriter", "claims_officer", "finance_officer", "admin"])
    .optional()
});

export const createQuoteSchema = z.object({
  productId: z.string().min(1),
  applicantId: z.string().min(1).optional(),
  coverageAmountDollars: z.number().positive().max(25_000_000),
  deductibleDollars: z.number().min(0).max(500_000),
  applicantAge: z.number().int().min(18).max(100),
  riskScore: z.number().min(0).max(100),
  priorClaimsCount: z.number().int().min(0).max(20).default(0),
  ruleVersion: z.enum(["2026.1", "2026.2"]).default("2026.2")
});

export const issuePolicySchema = z.object({
  quoteId: z.string().min(1),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  termMonths: z.number().int().min(6).max(24).default(12)
});

export const endorsementSchema = z.object({
  reason: z.string().min(5).max(500),
  newCoverageAmountDollars: z.number().positive(),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
});

export const renewalSchema = z.object({
  action: z.enum(["offer", "accept", "decline"]).default("offer"),
  renewalId: z.string().optional()
});

export const createClaimSchema = z.object({
  policyId: z.string().min(1),
  incidentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  incidentCategory: z.string().min(2).max(80),
  description: z.string().min(10).max(1500),
  claimedAmountDollars: z.number().positive().max(10_000_000),
  idempotencyKey: z.string().min(4).max(128).optional()
});

export const uploadEvidenceSchema = z.object({
  fileName: z.string().min(3).max(200),
  mimeType: z.enum(["application/pdf", "image/png", "image/jpeg", "text/plain"]),
  sizeBytes: z.number().int().positive().max(15_000_000),
  checksumSha256: z.string().min(16).max(64).optional()
});

export const assessClaimSchema = z.object({
  decision: z.enum(["request_info", "approve", "reject"]),
  recommendedPayoutDollars: z.number().min(0),
  notes: z.string().min(5).max(1000)
});

export const appealClaimSchema = z.object({
  reason: z.string().min(10).max(1000)
});

export const resolveAppealSchema = z.object({
  appealId: z.string().min(1),
  decision: z.enum(["upheld", "overturned"]),
  resolutionNotes: z.string().min(5).max(1000)
});

export const settleClaimSchema = z.object({
  idempotencyKey: z.string().min(6).max(128)
});

export const webhookPaymentSchema = z.object({
  eventId: z.string().min(3).max(128),
  provider: z.string().min(2).max(40).default("pay-sandbox"),
  settlementId: z.string().min(1),
  status: z.enum(["paid", "failed"]),
  amountCents: z.number().int().positive()
});
