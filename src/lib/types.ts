export type UserRole =
  | "policyholder"
  | "agent"
  | "underwriter"
  | "claims_officer"
  | "finance_officer"
  | "admin";

export type ProductCategory = "auto" | "health" | "home" | "life" | "commercial";

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  kycVerified: boolean;
  phoneMasked: string;
  createdAt: string;
}

export interface Product {
  id: string;
  code: string;
  name: string;
  category: ProductCategory;
  baseRateCents: number;
  minCoverageCents: number;
  maxCoverageCents: number;
  defaultDeductibleCents: number;
  ruleVersion: string;
  exclusions: string[];
  active: boolean;
}

export interface Quote {
  id: string;
  quoteNumber: string;
  productId: string;
  productCode: string;
  applicantId: string;
  agentId?: string;
  coverageAmountCents: number;
  deductibleCents: number;
  applicantAge: number;
  riskScore: number;
  priorClaimsCount: number;
  annualPremiumCents: number;
  monthlyPremiumCents: number;
  ruleVersion: string;
  status: "draft" | "quoted" | "accepted" | "expired" | "declined";
  validUntil: string;
  createdAt: string;
}

export interface Policy {
  id: string;
  policyNumber: string;
  quoteId?: string;
  productId: string;
  productName: string;
  category: ProductCategory;
  policyholderId: string;
  policyholderName: string;
  agentId?: string;
  underwriterId?: string;
  coverageAmountCents: number;
  deductibleCents: number;
  annualPremiumCents: number;
  ruleVersion: string;
  status: "pending_underwriting" | "active" | "expired" | "cancelled";
  effectiveDate: string;
  expiryDate: string;
  exclusions: string[];
  createdAt: string;
}

export interface Endorsement {
  id: string;
  policyId: string;
  requestedBy: string;
  approvedBy?: string;
  reason: string;
  newCoverageAmountCents: number;
  premiumDeltaCents: number;
  status: "pending" | "approved" | "rejected";
  effectiveDate: string;
  createdAt: string;
}

export interface Renewal {
  id: string;
  policyId: string;
  proposedPremiumCents: number;
  proposedExpiryDate: string;
  ruleVersion: string;
  status: "offered" | "accepted" | "declined";
  createdAt: string;
}

export type ClaimStatus =
  | "submitted"
  | "completeness_failed"
  | "under_review"
  | "approved"
  | "rejected"
  | "appealed"
  | "settled";

export interface Claim {
  id: string;
  claimNumber: string;
  policyId: string;
  policyNumber: string;
  claimantId: string;
  claimantName: string;
  assignedOfficerId?: string;
  incidentDate: string;
  incidentCategory: string;
  description: string;
  claimedAmountCents: number;
  approvedAmountCents?: number;
  status: ClaimStatus;
  eligibilityPassed: boolean;
  eligibilityReason: string;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClaimEvidence {
  id: string;
  claimId: string;
  uploadedBy: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  checksumSha256: string;
  verified: boolean;
  createdAt: string;
}

export interface ClaimAssessment {
  id: string;
  claimId: string;
  officerId: string;
  officerName: string;
  decision: "request_info" | "approve" | "reject";
  recommendedPayoutCents: number;
  anomalyScore: number;
  notes: string;
  createdAt: string;
}

export interface ClaimAppeal {
  id: string;
  claimId: string;
  appellantId: string;
  reviewedBy?: string;
  reason: string;
  status: "pending" | "upheld" | "overturned";
  resolutionNotes?: string;
  createdAt: string;
}

export interface Settlement {
  id: string;
  claimId: string;
  claimNumber: string;
  financeOfficerId: string;
  payoutAmountCents: number;
  idempotencyKey: string;
  paymentReference: string;
  status: "pending" | "paid" | "failed";
  paidAt?: string;
  createdAt: string;
}

export interface AuditLog {
  id: number;
  correlationId: string;
  actorId: string;
  actorRole: UserRole;
  action: string;
  resourceType: string;
  resourceId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface WebhookEvent {
  id: string;
  provider: string;
  eventId: string;
  signatureValid: boolean;
  payload: Record<string, unknown>;
  status: "received" | "processed" | "failed" | "duplicate";
  attempts: number;
  createdAt: string;
}

export interface BackgroundJob {
  id: string;
  jobType: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  status: "queued" | "processing" | "completed" | "failed";
  attempts: number;
  lastError?: string;
  createdAt: string;
}

export interface AnalyticsReport {
  totalClaims: number;
  volumesByStatus: Record<string, number>;
  volumesByCategory: Record<string, number>;
  averageProcessingHours: number;
  totalClaimedCents: number;
  totalSettledCents: number;
  anomalyCount: number;
  anomalies: Array<{
    claimId: string;
    policyId: string;
    severity: "medium" | "high";
    reason: string;
    advisoryOnly: true;
  }>;
  automatedDecisionMade: false;
  disclaimer: string;
}
