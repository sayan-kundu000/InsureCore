import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type {
  AuditLog,
  BackgroundJob,
  Claim,
  ClaimAppeal,
  ClaimAssessment,
  ClaimEvidence,
  Endorsement,
  Policy,
  Product,
  Quote,
  Renewal,
  Settlement,
  User,
  UserRole,
  WebhookEvent
} from "@/lib/types";
import {
  calculateQuoteWithOptionalPython,
  computeClaimsAnalytics,
  evaluateClaimEligibilityCents
} from "./pricing";
import {
  createRetryableJob,
  dispatchNotificationSandbox,
  generateSandboxStoragePresign,
  verifyWebhookSignature
} from "./integrations";
import { incrementMetric, logStructured } from "./logger";

export interface InsureCoreState {
  users: User[];
  products: Product[];
  quotes: Quote[];
  policies: Policy[];
  endorsements: Endorsement[];
  renewals: Renewal[];
  claims: Claim[];
  evidence: ClaimEvidence[];
  assessments: ClaimAssessment[];
  appeals: ClaimAppeal[];
  settlements: Settlement[];
  auditLogs: AuditLog[];
  webhookEvents: WebhookEvent[];
  jobs: BackgroundJob[];
  nextAuditId: number;
  settlementLocks: string[];
}

function getStateFilePath(): string {
  if (process.env.INSURECORE_STATE_FILE) {
    return process.env.INSURECORE_STATE_FILE;
  }
  if (process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return "/tmp/insurecore-state.json";
  }
  return path.join(process.cwd(), "data", "state.json");
}

function buildSeedState(): InsureCoreState {
  const users: User[] = [
    {
      id: "11111111-1111-4111-8111-111111111101",
      email: "alex.rivera@insurecore.demo",
      fullName: "Alex Rivera",
      role: "policyholder",
      kycVerified: true,
      phoneMasked: "+1-***-***-0101",
      createdAt: "2026-01-10T09:00:00Z"
    },
    {
      id: "11111111-1111-4111-8111-111111111102",
      email: "maya.chen@insurecore.demo",
      fullName: "Maya Chen",
      role: "agent",
      kycVerified: true,
      phoneMasked: "+1-***-***-0102",
      createdAt: "2026-01-10T09:05:00Z"
    },
    {
      id: "11111111-1111-4111-8111-111111111103",
      email: "liam.patel@insurecore.demo",
      fullName: "Liam Patel",
      role: "underwriter",
      kycVerified: true,
      phoneMasked: "+1-***-***-0103",
      createdAt: "2026-01-10T09:10:00Z"
    },
    {
      id: "11111111-1111-4111-8111-111111111104",
      email: "nora.brooks@insurecore.demo",
      fullName: "Nora Brooks",
      role: "claims_officer",
      kycVerified: true,
      phoneMasked: "+1-***-***-0104",
      createdAt: "2026-01-10T09:15:00Z"
    },
    {
      id: "11111111-1111-4111-8111-111111111105",
      email: "ethan.ross@insurecore.demo",
      fullName: "Ethan Ross",
      role: "finance_officer",
      kycVerified: true,
      phoneMasked: "+1-***-***-0105",
      createdAt: "2026-01-10T09:20:00Z"
    },
    {
      id: "11111111-1111-4111-8111-111111111106",
      email: "sara.admin@insurecore.demo",
      fullName: "Sara Vance",
      role: "admin",
      kycVerified: true,
      phoneMasked: "+1-***-***-0106",
      createdAt: "2026-01-10T09:25:00Z"
    }
  ];

  const products: Product[] = [
    {
      id: "22222222-2222-4222-8222-222222222201",
      code: "AUTO-SHIELD",
      name: "Auto Shield Comprehensive",
      category: "auto",
      baseRateCents: 1450,
      minCoverageCents: 2_500_000,
      maxCoverageCents: 25_000_000,
      defaultDeductibleCents: 50_000,
      ruleVersion: "2026.2",
      exclusions: ["racing", "dui", "commercial_rideshare_unendorsed"],
      active: true
    },
    {
      id: "22222222-2222-4222-8222-222222222202",
      code: "HEALTH-PLUS",
      name: "HealthPlus Essential Care",
      category: "health",
      baseRateCents: 2200,
      minCoverageCents: 5_000_000,
      maxCoverageCents: 100_000_000,
      defaultDeductibleCents: 100_000,
      ruleVersion: "2026.2",
      exclusions: ["cosmetic_elective", "experimental_non_approved"],
      active: true
    },
    {
      id: "22222222-2222-4222-8222-222222222203",
      code: "HOME-GUARD",
      name: "HomeGuard Property Secure",
      category: "home",
      baseRateCents: 980,
      minCoverageCents: 10_000_000,
      maxCoverageCents: 150_000_000,
      defaultDeductibleCents: 150_000,
      ruleVersion: "2026.2",
      exclusions: ["war", "intentional_damage", "unmaintained_roof_leak"],
      active: true
    },
    {
      id: "22222222-2222-4222-8222-222222222204",
      code: "LIFE-TERM20",
      name: "LifeHorizon 20-Year Term",
      category: "life",
      baseRateCents: 650,
      minCoverageCents: 10_000_000,
      maxCoverageCents: 200_000_000,
      defaultDeductibleCents: 0,
      ruleVersion: "2026.1",
      exclusions: ["fraudulent_disclosure"],
      active: true
    }
  ];

  const quotes: Quote[] = [
    {
      id: "q-1001",
      quoteNumber: "QTE-2026-1001",
      productId: products[0].id,
      productCode: products[0].code,
      applicantId: users[0].id,
      agentId: users[1].id,
      coverageAmountCents: 5_000_000,
      deductibleCents: 100_000,
      applicantAge: 34,
      riskScore: 22,
      priorClaimsCount: 0,
      annualPremiumCents: 74_211,
      monthlyPremiumCents: 6_184,
      ruleVersion: "2026.2",
      status: "accepted",
      validUntil: "2027-01-15",
      createdAt: "2026-02-01T10:00:00Z"
    },
    {
      id: "q-1002",
      quoteNumber: "QTE-2026-1002",
      productId: products[2].id,
      productCode: products[2].code,
      applicantId: users[0].id,
      agentId: users[1].id,
      coverageAmountCents: 25_000_000,
      deductibleCents: 250_000,
      applicantAge: 34,
      riskScore: 18,
      priorClaimsCount: 0,
      annualPremiumCents: 256_956,
      monthlyPremiumCents: 21_413,
      ruleVersion: "2026.2",
      status: "quoted",
      validUntil: "2027-03-01",
      createdAt: "2026-11-15T11:30:00Z"
    }
  ];

  const policies: Policy[] = [
    {
      id: "pol-1001",
      policyNumber: "POL-AUTO-2026-001",
      quoteId: "q-1001",
      productId: products[0].id,
      productName: products[0].name,
      category: "auto",
      policyholderId: users[0].id,
      policyholderName: users[0].fullName,
      agentId: users[1].id,
      underwriterId: users[2].id,
      coverageAmountCents: 5_000_000,
      deductibleCents: 100_000,
      annualPremiumCents: 74_211,
      ruleVersion: "2026.2",
      status: "active",
      effectiveDate: "2026-02-01",
      expiryDate: "2027-02-01",
      exclusions: products[0].exclusions,
      createdAt: "2026-02-01T10:30:00Z"
    },
    {
      id: "pol-1002",
      policyNumber: "POL-HLTH-2026-002",
      productId: products[1].id,
      productName: products[1].name,
      category: "health",
      policyholderId: users[0].id,
      policyholderName: users[0].fullName,
      agentId: users[1].id,
      underwriterId: users[2].id,
      coverageAmountCents: 15_000_000,
      deductibleCents: 100_000,
      annualPremiumCents: 342_500,
      ruleVersion: "2026.2",
      status: "active",
      effectiveDate: "2026-03-01",
      expiryDate: "2027-03-01",
      exclusions: products[1].exclusions,
      createdAt: "2026-03-01T08:00:00Z"
    },
    {
      id: "pol-1003",
      policyNumber: "POL-HOME-2025-003",
      productId: products[2].id,
      productName: products[2].name,
      category: "home",
      policyholderId: users[0].id,
      policyholderName: users[0].fullName,
      agentId: users[1].id,
      underwriterId: users[2].id,
      coverageAmountCents: 30_000_000,
      deductibleCents: 200_000,
      annualPremiumCents: 294_000,
      ruleVersion: "2026.1",
      status: "expired",
      effectiveDate: "2025-01-01",
      expiryDate: "2026-01-01",
      exclusions: products[2].exclusions,
      createdAt: "2025-01-01T08:00:00Z"
    }
  ];

  const endorsements: Endorsement[] = [
    {
      id: "end-1001",
      policyId: "pol-1001",
      requestedBy: users[0].id,
      approvedBy: users[2].id,
      reason: "Increase comprehensive collision limit after vehicle upgrade",
      newCoverageAmountCents: 6_500_000,
      premiumDeltaCents: 18_400,
      status: "pending",
      effectiveDate: "2026-12-15",
      createdAt: "2026-12-01T14:00:00Z"
    }
  ];

  const renewals: Renewal[] = [
    {
      id: "ren-1001",
      policyId: "pol-1001",
      proposedPremiumCents: 76_800,
      proposedExpiryDate: "2028-02-01",
      ruleVersion: "2026.2",
      status: "offered",
      createdAt: "2026-12-02T09:00:00Z"
    }
  ];

  const claims: Claim[] = [
    {
      id: "clm-1001",
      claimNumber: "CLM-2026-1001",
      policyId: "pol-1001",
      policyNumber: "POL-AUTO-2026-001",
      claimantId: users[0].id,
      claimantName: users[0].fullName,
      assignedOfficerId: users[3].id,
      incidentDate: "2026-11-18",
      incidentCategory: "collision",
      description: "Rear-end highway collision at intersection; bumper and sensor assembly damage.",
      claimedAmountCents: 480_000,
      approvedAmountCents: 380_000,
      status: "approved",
      eligibilityPassed: true,
      eligibilityReason: "Claim meets active status, effective dates, exclusion rules, and deductible threshold.",
      idempotencyKey: "seed-claim-1001",
      createdAt: "2026-11-19T09:15:00Z",
      updatedAt: "2026-11-20T15:30:00Z"
    },
    {
      id: "clm-1002",
      claimNumber: "CLM-2026-1002",
      policyId: "pol-1002",
      policyNumber: "POL-HLTH-2026-002",
      claimantId: users[0].id,
      claimantName: users[0].fullName,
      assignedOfficerId: users[3].id,
      incidentDate: "2026-11-28",
      incidentCategory: "hospitalization",
      description: "Emergency orthopedic outpatient surgery and diagnostic imaging.",
      claimedAmountCents: 1_250_000,
      status: "under_review",
      eligibilityPassed: true,
      eligibilityReason: "Claim meets active status, effective dates, exclusion rules, and deductible threshold.",
      idempotencyKey: "seed-claim-1002",
      createdAt: "2026-11-29T10:00:00Z",
      updatedAt: "2026-11-30T11:20:00Z"
    },
    {
      id: "clm-1003",
      claimNumber: "CLM-2026-1003",
      policyId: "pol-1001",
      policyNumber: "POL-AUTO-2026-001",
      claimantId: users[0].id,
      claimantName: users[0].fullName,
      assignedOfficerId: users[3].id,
      incidentDate: "2026-10-12",
      incidentCategory: "windshield",
      description: "Cracked front windshield from highway gravel impact.",
      claimedAmountCents: 185_000,
      approvedAmountCents: 85_000,
      status: "settled",
      eligibilityPassed: true,
      eligibilityReason: "Claim meets active status, effective dates, exclusion rules, and deductible threshold.",
      idempotencyKey: "seed-claim-1003",
      createdAt: "2026-10-13T08:00:00Z",
      updatedAt: "2026-10-14T16:45:00Z"
    }
  ];

  const evidence: ClaimEvidence[] = [
    {
      id: "ev-1001",
      claimId: "clm-1001",
      uploadedBy: users[0].id,
      fileName: "police_report_1001.pdf",
      mimeType: "application/pdf",
      sizeBytes: 248_192,
      storageKey: "claims/clm-1001/9a71c2b1_police_report_1001.pdf",
      checksumSha256: "9a71c2b18f40e719c240a7712b3a9102d11f90c3b201a11e221b4019a283f001",
      verified: true,
      createdAt: "2026-11-19T09:20:00Z"
    },
    {
      id: "ev-1002",
      claimId: "clm-1002",
      uploadedBy: users[0].id,
      fileName: "hospital_discharge_invoice.pdf",
      mimeType: "application/pdf",
      sizeBytes: 412_000,
      storageKey: "claims/clm-1002/b3e221a0_hospital_discharge_invoice.pdf",
      checksumSha256: "b3e221a09d71e550c1209871f23c8821d33f11e8b402a99c113d5028b194e112",
      verified: true,
      createdAt: "2026-11-29T10:15:00Z"
    }
  ];

  const assessments: ClaimAssessment[] = [
    {
      id: "asmt-1001",
      claimId: "clm-1001",
      officerId: users[3].id,
      officerName: users[3].fullName,
      decision: "approve",
      recommendedPayoutCents: 380_000,
      anomalyScore: 14,
      notes: "Police report and repair estimate verified against $1,000 deductible.",
      createdAt: "2026-11-20T15:30:00Z"
    }
  ];

  const appeals: ClaimAppeal[] = [];

  const settlements: Settlement[] = [
    {
      id: "set-1003",
      claimId: "clm-1003",
      claimNumber: "CLM-2026-1003",
      financeOfficerId: users[4].id,
      payoutAmountCents: 85_000,
      idempotencyKey: "pay-clm-1003-v1",
      paymentReference: "PAY-SBX-8F102C",
      status: "paid",
      paidAt: "2026-10-14T16:45:00Z",
      createdAt: "2026-10-14T16:40:00Z"
    }
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 1,
      correlationId: "req_seed_001",
      actorId: users[2].id,
      actorRole: "underwriter",
      action: "POLICY_ISSUED",
      resourceType: "policy",
      resourceId: "pol-1001",
      metadata: { policyNumber: "POL-AUTO-2026-001", ruleVersion: "2026.2" },
      createdAt: "2026-02-01T10:30:00Z"
    },
    {
      id: 2,
      correlationId: "req_seed_002",
      actorId: users[3].id,
      actorRole: "claims_officer",
      action: "CLAIM_ASSESSMENT_APPROVED",
      resourceType: "claim",
      resourceId: "clm-1001",
      metadata: { recommendedPayoutCents: 380_000 },
      createdAt: "2026-11-20T15:30:00Z"
    },
    {
      id: 3,
      correlationId: "req_seed_003",
      actorId: users[4].id,
      actorRole: "finance_officer",
      action: "CLAIM_SETTLEMENT_PAID",
      resourceType: "settlement",
      resourceId: "set-1003",
      metadata: { claimId: "clm-1003", payoutAmountCents: 85_000, idempotencyKey: "pay-clm-1003-v1" },
      createdAt: "2026-10-14T16:45:00Z"
    }
  ];

  return {
    users,
    products,
    quotes,
    policies,
    endorsements,
    renewals,
    claims,
    evidence,
    assessments,
    appeals,
    settlements,
    auditLogs,
    webhookEvents: [],
    jobs: [],
    nextAuditId: 4,
    settlementLocks: []
  };
}

declare global {
  // eslint-disable-next-line no-var
  var __insurecoreMemoryState: InsureCoreState | undefined;
}

export function loadState(): InsureCoreState {
  if (globalThis.__insurecoreMemoryState) {
    return globalThis.__insurecoreMemoryState;
  }
  const filePath = getStateFilePath();
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, "utf8");
      const parsed = JSON.parse(raw) as InsureCoreState;
      globalThis.__insurecoreMemoryState = parsed;
      return parsed;
    }
  } catch {
    // Re-seed if local file cannot be parsed
  }
  const seed = buildSeedState();
  saveState(seed);
  return seed;
}

export function saveState(state: InsureCoreState): void {
  globalThis.__insurecoreMemoryState = state;
  const filePath = getStateFilePath();
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(state, null, 2), "utf8");
  } catch {
    // Serverless read-only fallback keeps memory state active
  }
}

export function resetState(): InsureCoreState {
  const seed = buildSeedState();
  saveState(seed);
  return seed;
}

export function appendAudit(
  state: InsureCoreState,
  params: {
    correlationId: string;
    actorId: string;
    actorRole: UserRole;
    action: string;
    resourceType: string;
    resourceId: string;
    metadata?: Record<string, unknown>;
  }
): AuditLog {
  const entry: AuditLog = {
    id: state.nextAuditId++,
    correlationId: params.correlationId,
    actorId: params.actorId,
    actorRole: params.actorRole,
    action: params.action,
    resourceType: params.resourceType,
    resourceId: params.resourceId,
    metadata: params.metadata ?? {},
    createdAt: new Date().toISOString()
  };
  state.auditLogs.unshift(entry);
  return entry;
}

export async function createQuoteRecord(params: {
  actor: User;
  productId: string;
  applicantId?: string;
  coverageAmountDollars: number;
  deductibleDollars: number;
  applicantAge: number;
  riskScore: number;
  priorClaimsCount: number;
  ruleVersion: string;
  correlationId: string;
}): Promise<Quote> {
  const state = loadState();
  const product = state.products.find((p) => p.id === params.productId || p.code === params.productId);
  if (!product) {
    throw new Error("Product not found");
  }
  const coverageAmountCents = Math.round(params.coverageAmountDollars * 100);
  const deductibleCents = Math.round(params.deductibleDollars * 100);

  if (coverageAmountCents < product.minCoverageCents || coverageAmountCents > product.maxCoverageCents) {
    throw new Error(
      `Coverage must be between $${(product.minCoverageCents / 100).toLocaleString()} and $${(product.maxCoverageCents / 100).toLocaleString()}`
    );
  }

  const math = await calculateQuoteWithOptionalPython({
    productCode: product.code,
    category: product.category,
    coverageAmountCents,
    deductibleCents,
    applicantAge: params.applicantAge,
    riskScore: params.riskScore,
    priorClaimsCount: params.priorClaimsCount,
    ruleVersion: params.ruleVersion
  });

  const applicantId =
    params.actor.role === "policyholder"
      ? params.actor.id
      : params.applicantId || state.users[0].id;

  const quote: Quote = {
    id: `q-${crypto.randomBytes(4).toString("hex")}`,
    quoteNumber: `QTE-2026-${Math.floor(1000 + Math.random() * 9000)}`,
    productId: product.id,
    productCode: product.code,
    applicantId,
    agentId: params.actor.role === "agent" ? params.actor.id : undefined,
    coverageAmountCents,
    deductibleCents,
    applicantAge: params.applicantAge,
    riskScore: params.riskScore,
    priorClaimsCount: params.priorClaimsCount,
    annualPremiumCents: math.annualPremiumCents,
    monthlyPremiumCents: math.monthlyPremiumCents,
    ruleVersion: math.ruleVersion,
    status: "quoted",
    validUntil: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
    createdAt: new Date().toISOString()
  };

  state.quotes.unshift(quote);
  appendAudit(state, {
    correlationId: params.correlationId,
    actorId: params.actor.id,
    actorRole: params.actor.role,
    action: "QUOTE_CALCULATED",
    resourceType: "quote",
    resourceId: quote.id,
    metadata: { quoteNumber: quote.quoteNumber, ruleVersion: quote.ruleVersion, annualPremiumCents: quote.annualPremiumCents }
  });
  incrementMetric("quotesCalculatedTotal");
  saveState(state);
  return quote;
}

export function issuePolicyFromQuote(params: {
  actor: User;
  quoteId: string;
  effectiveDate: string;
  termMonths: number;
  correlationId: string;
}): Policy {
  const state = loadState();
  const quote = state.quotes.find((q) => q.id === params.quoteId);
  if (!quote) throw new Error("Quote not found");
  if (quote.status === "accepted") throw new Error("Quote has already been converted to a policy");

  const product = state.products.find((p) => p.id === quote.productId);
  if (!product) throw new Error("Product not found");

  const holder = state.users.find((u) => u.id === quote.applicantId) ?? state.users[0];
  const eff = new Date(`${params.effectiveDate}T00:00:00Z`);
  eff.setUTCMonth(eff.getUTCMonth() + params.termMonths);
  const expiryDate = eff.toISOString().slice(0, 10);

  const policy: Policy = {
    id: `pol-${crypto.randomBytes(4).toString("hex")}`,
    policyNumber: `POL-${product.category.toUpperCase()}-2026-${Math.floor(100 + Math.random() * 900)}`,
    quoteId: quote.id,
    productId: product.id,
    productName: product.name,
    category: product.category,
    policyholderId: holder.id,
    policyholderName: holder.fullName,
    agentId: quote.agentId ?? state.users[1].id,
    underwriterId: params.actor.role === "underwriter" ? params.actor.id : state.users[2].id,
    coverageAmountCents: quote.coverageAmountCents,
    deductibleCents: quote.deductibleCents,
    annualPremiumCents: quote.annualPremiumCents,
    ruleVersion: quote.ruleVersion,
    status: "active",
    effectiveDate: params.effectiveDate,
    expiryDate,
    exclusions: [...product.exclusions],
    createdAt: new Date().toISOString()
  };

  quote.status = "accepted";
  state.policies.unshift(policy);
  appendAudit(state, {
    correlationId: params.correlationId,
    actorId: params.actor.id,
    actorRole: params.actor.role,
    action: "POLICY_ISSUED",
    resourceType: "policy",
    resourceId: policy.id,
    metadata: { policyNumber: policy.policyNumber, quoteId: quote.id }
  });
  saveState(state);
  return policy;
}

export function requestOrApplyEndorsement(params: {
  actor: User;
  policyId: string;
  reason: string;
  newCoverageAmountDollars: number;
  effectiveDate: string;
  correlationId: string;
}): Endorsement {
  const state = loadState();
  const policy = state.policies.find((p) => p.id === params.policyId);
  if (!policy) throw new Error("Policy not found");
  if (policy.status !== "active") throw new Error("Only active policies can be endorsed");

  const newCoverageCents = Math.round(params.newCoverageAmountDollars * 100);
  const ratio = newCoverageCents / policy.coverageAmountCents;
  const premiumDeltaCents = Math.round(policy.annualPremiumCents * (ratio - 1));
  const autoApprove = params.actor.role === "underwriter" || params.actor.role === "admin";

  const endorsement: Endorsement = {
    id: `end-${crypto.randomBytes(4).toString("hex")}`,
    policyId: policy.id,
    requestedBy: params.actor.id,
    approvedBy: autoApprove ? params.actor.id : undefined,
    reason: params.reason,
    newCoverageAmountCents: newCoverageCents,
    premiumDeltaCents,
    status: autoApprove ? "approved" : "pending",
    effectiveDate: params.effectiveDate,
    createdAt: new Date().toISOString()
  };

  if (autoApprove) {
    policy.coverageAmountCents = newCoverageCents;
    policy.annualPremiumCents = Math.max(12_000, policy.annualPremiumCents + premiumDeltaCents);
  }

  state.endorsements.unshift(endorsement);
  appendAudit(state, {
    correlationId: params.correlationId,
    actorId: params.actor.id,
    actorRole: params.actor.role,
    action: autoApprove ? "ENDORSEMENT_APPROVED" : "ENDORSEMENT_REQUESTED",
    resourceType: "endorsement",
    resourceId: endorsement.id,
    metadata: { policyId: policy.id, premiumDeltaCents }
  });
  saveState(state);
  return endorsement;
}

export function handlePolicyRenewal(params: {
  actor: User;
  policyId: string;
  action: "offer" | "accept" | "decline";
  renewalId?: string;
  correlationId: string;
}): Renewal {
  const state = loadState();
  const policy = state.policies.find((p) => p.id === params.policyId);
  if (!policy) throw new Error("Policy not found");

  if (params.action === "offer") {
    const exp = new Date(`${policy.expiryDate}T00:00:00Z`);
    exp.setUTCFullYear(exp.getUTCFullYear() + 1);
    const renewal: Renewal = {
      id: `ren-${crypto.randomBytes(4).toString("hex")}`,
      policyId: policy.id,
      proposedPremiumCents: Math.round(policy.annualPremiumCents * 1.04),
      proposedExpiryDate: exp.toISOString().slice(0, 10),
      ruleVersion: "2026.2",
      status: "offered",
      createdAt: new Date().toISOString()
    };
    state.renewals.unshift(renewal);
    appendAudit(state, {
      correlationId: params.correlationId,
      actorId: params.actor.id,
      actorRole: params.actor.role,
      action: "RENEWAL_OFFERED",
      resourceType: "renewal",
      resourceId: renewal.id,
      metadata: { policyId: policy.id, proposedPremiumCents: renewal.proposedPremiumCents }
    });
    saveState(state);
    return renewal;
  }

  const renewal =
    state.renewals.find((r) => r.id === params.renewalId && r.policyId === policy.id) ??
    state.renewals.find((r) => r.policyId === policy.id && r.status === "offered");
  if (!renewal) throw new Error("No open renewal offer found for policy");

  renewal.status = params.action === "accept" ? "accepted" : "declined";
  if (params.action === "accept") {
    policy.annualPremiumCents = renewal.proposedPremiumCents;
    policy.expiryDate = renewal.proposedExpiryDate;
    policy.status = "active";
  }

  appendAudit(state, {
    correlationId: params.correlationId,
    actorId: params.actor.id,
    actorRole: params.actor.role,
    action: params.action === "accept" ? "RENEWAL_ACCEPTED" : "RENEWAL_DECLINED",
    resourceType: "renewal",
    resourceId: renewal.id,
    metadata: { policyId: policy.id, newExpiry: policy.expiryDate }
  });
  saveState(state);
  return renewal;
}

export function submitClaimRecord(params: {
  actor: User;
  policyId: string;
  incidentDate: string;
  incidentCategory: string;
  description: string;
  claimedAmountDollars: number;
  idempotencyKey?: string;
  correlationId: string;
}): { claim: Claim; deduplicated: boolean } {
  const state = loadState();
  if (params.idempotencyKey) {
    const existing = state.claims.find((c) => c.idempotencyKey === params.idempotencyKey);
    if (existing) {
      return { claim: existing, deduplicated: true };
    }
  }

  const policy = state.policies.find((p) => p.id === params.policyId);
  if (!policy) throw new Error("Policy not found");

  if (params.actor.role === "policyholder" && policy.policyholderId !== params.actor.id) {
    throw new Error("FORBIDDEN: Cannot file a claim on another policyholder's policy");
  }

  const claimedAmountCents = Math.round(params.claimedAmountDollars * 100);

  // Duplicate claim guard: same policy + incidentDate + incidentCategory + claimedAmountCents
  const duplicateContent = state.claims.find(
    (c) =>
      c.policyId === policy.id &&
      c.incidentDate === params.incidentDate &&
      c.incidentCategory.toLowerCase() === params.incidentCategory.toLowerCase() &&
      c.claimedAmountCents === claimedAmountCents &&
      c.status !== "rejected"
  );
  if (duplicateContent) {
    throw new Error(`DUPLICATE_CLAIM: A claim (${duplicateContent.claimNumber}) already exists for this incident`);
  }

  const eligibility = evaluateClaimEligibilityCents({
    policy,
    incidentDate: params.incidentDate,
    incidentCategory: params.incidentCategory,
    claimedAmountCents
  });

  const now = new Date().toISOString();
  const claim: Claim = {
    id: `clm-${crypto.randomBytes(4).toString("hex")}`,
    claimNumber: `CLM-2026-${Math.floor(2000 + Math.random() * 7999)}`,
    policyId: policy.id,
    policyNumber: policy.policyNumber,
    claimantId: policy.policyholderId,
    claimantName: policy.policyholderName,
    assignedOfficerId: state.users[3].id,
    incidentDate: params.incidentDate,
    incidentCategory: params.incidentCategory,
    description: params.description,
    claimedAmountCents,
    approvedAmountCents: eligibility.eligible ? eligibility.netPayableEstimateCents : 0,
    status: eligibility.eligible ? "submitted" : "completeness_failed",
    eligibilityPassed: eligibility.eligible,
    eligibilityReason: eligibility.reason,
    idempotencyKey: params.idempotencyKey,
    createdAt: now,
    updatedAt: now
  };

  state.claims.unshift(claim);
  state.jobs.unshift(
    createRetryableJob("claim_notification", `notify_${claim.id}`, {
      claimId: claim.id,
      status: claim.status
    })
  );
  dispatchNotificationSandbox({
    recipientEmail: state.users.find((u) => u.id === policy.policyholderId)?.email ?? "holder@insurecore.demo",
    channel: "email",
    subject: `Claim ${claim.claimNumber} received`,
    message: `Status: ${claim.status}`
  });

  appendAudit(state, {
    correlationId: params.correlationId,
    actorId: params.actor.id,
    actorRole: params.actor.role,
    action: "CLAIM_SUBMITTED",
    resourceType: "claim",
    resourceId: claim.id,
    metadata: {
      claimNumber: claim.claimNumber,
      eligibilityPassed: claim.eligibilityPassed,
      claimedAmountCents
    }
  });
  incrementMetric("claimsSubmittedTotal");
  saveState(state);
  return { claim, deduplicated: false };
}

export function attachEvidenceToClaim(params: {
  actor: User;
  claimId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  checksumSha256?: string;
  correlationId: string;
}): { evidence: ClaimEvidence; uploadUrl: string } {
  const state = loadState();
  const claim = state.claims.find((c) => c.id === params.claimId);
  if (!claim) throw new Error("Claim not found");

  if (params.actor.role === "policyholder" && claim.claimantId !== params.actor.id) {
    throw new Error("FORBIDDEN: Cannot upload evidence to another claimant's claim");
  }

  const presign = generateSandboxStoragePresign(claim.id, params.fileName, params.checksumSha256);
  const ev: ClaimEvidence = {
    id: `ev-${crypto.randomBytes(4).toString("hex")}`,
    claimId: claim.id,
    uploadedBy: params.actor.id,
    fileName: params.fileName,
    mimeType: params.mimeType,
    sizeBytes: params.sizeBytes,
    storageKey: presign.storageKey,
    checksumSha256: presign.checksumSha256,
    verified: true,
    createdAt: new Date().toISOString()
  };

  state.evidence.unshift(ev);
  if (claim.status === "submitted" || claim.status === "completeness_failed") {
    if (claim.eligibilityPassed) {
      claim.status = "under_review";
      claim.updatedAt = new Date().toISOString();
    }
  }

  appendAudit(state, {
    correlationId: params.correlationId,
    actorId: params.actor.id,
    actorRole: params.actor.role,
    action: "EVIDENCE_UPLOADED",
    resourceType: "evidence",
    resourceId: ev.id,
    metadata: { claimId: claim.id, fileName: ev.fileName }
  });
  saveState(state);
  return { evidence: ev, uploadUrl: presign.uploadUrl };
}

export function assessClaimDecision(params: {
  actor: User;
  claimId: string;
  decision: "request_info" | "approve" | "reject";
  recommendedPayoutDollars: number;
  notes: string;
  correlationId: string;
}): { claim: Claim; assessment: ClaimAssessment } {
  const state = loadState();
  const claim = state.claims.find((c) => c.id === params.claimId);
  if (!claim) throw new Error("Claim not found");

  if (claim.status === "settled") {
    throw new Error("CONFLICT: Claim is already settled and cannot be re-assessed");
  }
  if (claim.status === "approved" && params.decision === "approve") {
    throw new Error("CONFLICT: Claim is already approved; duplicate approval is blocked");
  }

  const evidenceCount = state.evidence.filter((e) => e.claimId === claim.id).length;
  if (params.decision === "approve") {
    if (!claim.eligibilityPassed) {
      throw new Error("RULE_VIOLATION: Ineligible claim cannot be approved");
    }
    if (evidenceCount === 0) {
      throw new Error("MISSING_EVIDENCE: At least one verified evidence document is required before approval");
    }
  }

  const policy = state.policies.find((p) => p.id === claim.policyId);
  const maxPayableCents = policy
    ? Math.min(Math.max(0, claim.claimedAmountCents - policy.deductibleCents), policy.coverageAmountCents)
    : claim.claimedAmountCents;
  const payoutCents = Math.min(Math.round(params.recommendedPayoutDollars * 100), maxPayableCents);

  const assessment: ClaimAssessment = {
    id: `asmt-${crypto.randomBytes(4).toString("hex")}`,
    claimId: claim.id,
    officerId: params.actor.id,
    officerName: params.actor.fullName,
    decision: params.decision,
    recommendedPayoutCents: payoutCents,
    anomalyScore: policy && claim.claimedAmountCents / policy.coverageAmountCents > 0.8 ? 82 : 12,
    notes: params.notes,
    createdAt: new Date().toISOString()
  };

  if (params.decision === "approve") {
    claim.status = "approved";
    claim.approvedAmountCents = payoutCents;
  } else if (params.decision === "reject") {
    claim.status = "rejected";
    claim.approvedAmountCents = 0;
  } else {
    claim.status = "completeness_failed";
  }
  claim.updatedAt = new Date().toISOString();

  state.assessments.unshift(assessment);
  appendAudit(state, {
    correlationId: params.correlationId,
    actorId: params.actor.id,
    actorRole: params.actor.role,
    action: `CLAIM_ASSESSMENT_${params.decision.toUpperCase()}`,
    resourceType: "claim",
    resourceId: claim.id,
    metadata: { recommendedPayoutCents: payoutCents, newStatus: claim.status }
  });
  saveState(state);
  return { claim, assessment };
}

export function submitClaimAppeal(params: {
  actor: User;
  claimId: string;
  reason: string;
  correlationId: string;
}): { claim: Claim; appeal: ClaimAppeal } {
  const state = loadState();
  const claim = state.claims.find((c) => c.id === params.claimId);
  if (!claim) throw new Error("Claim not found");
  if (params.actor.role === "policyholder" && claim.claimantId !== params.actor.id) {
    throw new Error("FORBIDDEN: Cannot appeal another user's claim");
  }
  if (claim.status !== "rejected" && claim.status !== "completeness_failed") {
    throw new Error("Only rejected or incomplete claims can be appealed");
  }

  const appeal: ClaimAppeal = {
    id: `apl-${crypto.randomBytes(4).toString("hex")}`,
    claimId: claim.id,
    appellantId: params.actor.id,
    reason: params.reason,
    status: "pending",
    createdAt: new Date().toISOString()
  };
  claim.status = "appealed";
  claim.updatedAt = new Date().toISOString();
  state.appeals.unshift(appeal);
  appendAudit(state, {
    correlationId: params.correlationId,
    actorId: params.actor.id,
    actorRole: params.actor.role,
    action: "CLAIM_APPEAL_SUBMITTED",
    resourceType: "appeal",
    resourceId: appeal.id,
    metadata: { claimId: claim.id }
  });
  saveState(state);
  return { claim, appeal };
}

export function resolveClaimAppeal(params: {
  actor: User;
  claimId: string;
  appealId: string;
  decision: "upheld" | "overturned";
  resolutionNotes: string;
  correlationId: string;
}): { claim: Claim; appeal: ClaimAppeal } {
  const state = loadState();
  const claim = state.claims.find((c) => c.id === params.claimId);
  if (!claim) throw new Error("Claim not found");
  const appeal = state.appeals.find((a) => a.id === params.appealId && a.claimId === claim.id);
  if (!appeal) throw new Error("Appeal not found");

  appeal.status = params.decision;
  appeal.reviewedBy = params.actor.id;
  appeal.resolutionNotes = params.resolutionNotes;

  claim.status = params.decision === "overturned" ? "under_review" : "rejected";
  claim.updatedAt = new Date().toISOString();

  appendAudit(state, {
    correlationId: params.correlationId,
    actorId: params.actor.id,
    actorRole: params.actor.role,
    action: `CLAIM_APPEAL_${params.decision.toUpperCase()}`,
    resourceType: "appeal",
    resourceId: appeal.id,
    metadata: { claimId: claim.id, newClaimStatus: claim.status }
  });
  saveState(state);
  return { claim, appeal };
}

/**
 * Domain-specific Capstone Guard:
 * A claim must NEVER be approved or paid twice.
 * Enforces atomic settlement lock + idempotency key + status invariant.
 */
export function settleClaimTransaction(params: {
  actor: User;
  claimId: string;
  idempotencyKey: string;
  correlationId: string;
}): { settlement: Settlement; claim: Claim; idempotentReplay: boolean } {
  const state = loadState();

  const existingByKey = state.settlements.find((s) => s.idempotencyKey === params.idempotencyKey);
  if (existingByKey) {
    const claim = state.claims.find((c) => c.id === existingByKey.claimId)!;
    return { settlement: existingByKey, claim, idempotentReplay: true };
  }

  const claim = state.claims.find((c) => c.id === params.claimId);
  if (!claim) throw new Error("Claim not found");

  if (state.settlementLocks.includes(claim.id) || claim.status === "settled") {
    incrementMetric("duplicateSettlementBlockedTotal");
    throw new Error("DUPLICATE_SETTLEMENT: Claim has already been settled or locked for payout");
  }

  const existingSettlement = state.settlements.find((s) => s.claimId === claim.id);
  if (existingSettlement) {
    incrementMetric("duplicateSettlementBlockedTotal");
    throw new Error("DUPLICATE_SETTLEMENT: Existing settlement record blocks double payment");
  }

  if (claim.status !== "approved") {
    throw new Error(`INVALID_STATE: Only approved claims can be settled (current: ${claim.status})`);
  }

  const policy = state.policies.find((p) => p.id === claim.policyId);
  if (!policy || !claim.eligibilityPassed) {
    throw new Error("ELIGIBILITY_FAILED: Policy eligibility must pass before settlement");
  }

  const payoutCents = claim.approvedAmountCents ?? 0;
  if (payoutCents <= 0) {
    throw new Error("INVALID_PAYOUT: Approved payout amount must be greater than zero");
  }

  state.settlementLocks.push(claim.id);
  try {
    const now = new Date().toISOString();
    const settlement: Settlement = {
      id: `set-${crypto.randomBytes(4).toString("hex")}`,
      claimId: claim.id,
      claimNumber: claim.claimNumber,
      financeOfficerId: params.actor.id,
      payoutAmountCents: payoutCents,
      idempotencyKey: params.idempotencyKey,
      paymentReference: `PAY-SBX-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
      status: "paid",
      paidAt: now,
      createdAt: now
    };
    claim.status = "settled";
    claim.updatedAt = now;
    state.settlements.unshift(settlement);

    appendAudit(state, {
      correlationId: params.correlationId,
      actorId: params.actor.id,
      actorRole: params.actor.role,
      action: "CLAIM_SETTLEMENT_PAID",
      resourceType: "settlement",
      resourceId: settlement.id,
      metadata: {
        claimId: claim.id,
        payoutAmountCents: payoutCents,
        idempotencyKey: params.idempotencyKey
      }
    });
    incrementMetric("claimsSettledTotal");
    logStructured("info", "settlement_paid", {
      correlationId: params.correlationId,
      claimId: claim.id,
      payoutCents
    });
    saveState(state);
    return { settlement, claim, idempotentReplay: false };
  } finally {
    state.settlementLocks = state.settlementLocks.filter((id) => id !== claim.id);
  }
}

export function processPaymentWebhook(params: {
  payload: { eventId: string; provider: string; settlementId: string; status: "paid" | "failed"; amountCents: number };
  signatureHeader: string | null;
  correlationId: string;
}): { event: WebhookEvent; deduplicated: boolean } {
  const state = loadState();
  const sigValid = verifyWebhookSignature(params.payload, params.signatureHeader);
  if (!sigValid) {
    incrementMetric("webhookRejectedTotal");
    throw new Error("INVALID_SIGNATURE: Webhook HMAC-SHA256 verification failed");
  }

  const existing = state.webhookEvents.find(
    (w) => w.provider === params.payload.provider && w.eventId === params.payload.eventId
  );
  if (existing) {
    existing.attempts += 1;
    existing.status = "duplicate";
    saveState(state);
    return { event: existing, deduplicated: true };
  }

  const settlement = state.settlements.find((s) => s.id === params.payload.settlementId);
  if (settlement) {
    settlement.status = params.payload.status;
  }

  const event: WebhookEvent = {
    id: `wh-${crypto.randomBytes(4).toString("hex")}`,
    provider: params.payload.provider,
    eventId: params.payload.eventId,
    signatureValid: true,
    payload: params.payload as unknown as Record<string, unknown>,
    status: "processed",
    attempts: 1,
    createdAt: new Date().toISOString()
  };

  state.webhookEvents.unshift(event);
  appendAudit(state, {
    correlationId: params.correlationId,
    actorId: "system-webhook",
    actorRole: "admin",
    action: "WEBHOOK_PROCESSED",
    resourceType: "webhook",
    resourceId: event.id,
    metadata: { eventId: params.payload.eventId, provider: params.payload.provider }
  });
  incrementMetric("webhookVerifiedTotal");
  saveState(state);
  return { event, deduplicated: false };
}

export function getAnalyticsSummary() {
  const state = loadState();
  const settledTotalCents = state.settlements
    .filter((s) => s.status === "paid")
    .reduce((acc, s) => acc + s.payoutAmountCents, 0);
  return computeClaimsAnalytics(state.claims, state.policies, settledTotalCents);
}
