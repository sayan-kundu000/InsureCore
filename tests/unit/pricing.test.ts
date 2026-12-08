import { describe, expect, it } from "vitest";
import { calculateQuoteCents, evaluateClaimEligibilityCents } from "@/server/pricing";
import type { Policy } from "@/lib/types";

const activePolicy: Policy = {
  id: "pol-test",
  policyNumber: "POL-TEST-1",
  productId: "p1",
  productName: "Auto Shield",
  category: "auto",
  policyholderId: "u1",
  policyholderName: "Alex Rivera",
  coverageAmountCents: 2_000_000, // $20,000
  deductibleCents: 100_000, // $1,000
  annualPremiumCents: 80_000,
  ruleVersion: "2026.2",
  status: "active",
  effectiveDate: "2026-01-01",
  expiryDate: "2026-12-31",
  exclusions: ["racing", "dui"],
  createdAt: "2026-01-01T00:00:00Z"
};

describe("Pricing & Eligibility Engine", () => {
  it("computes deterministic premiums across rule versions", () => {
    const v1 = calculateQuoteCents({
      category: "auto",
      coverageAmountCents: 5_000_000,
      deductibleCents: 100_000,
      applicantAge: 32,
      riskScore: 20,
      priorClaimsCount: 0,
      ruleVersion: "2026.1"
    });
    const v2 = calculateQuoteCents({
      category: "auto",
      coverageAmountCents: 5_000_000,
      deductibleCents: 100_000,
      applicantAge: 32,
      riskScore: 20,
      priorClaimsCount: 0,
      ruleVersion: "2026.2"
    });
    expect(v2.annualPremiumCents).toBeGreaterThan(v1.annualPremiumCents);
    expect(v1.monthlyPremiumCents).toBe(Math.round(v1.annualPremiumCents / 12));
  });

  it("blocks claims outside effective dates or matching exclusions", () => {
    const outOfWindow = evaluateClaimEligibilityCents({
      policy: activePolicy,
      incidentDate: "2027-01-05",
      incidentCategory: "collision",
      claimedAmountCents: 500_000
    });
    expect(outOfWindow.eligible).toBe(false);

    const excluded = evaluateClaimEligibilityCents({
      policy: activePolicy,
      incidentDate: "2026-06-10",
      incidentCategory: "racing",
      claimedAmountCents: 500_000
    });
    expect(excluded.eligible).toBe(false);
    expect(excluded.reason).toContain("exclusions");
  });

  it("caps payable payout at coverage limit after deductible", () => {
    const capped = evaluateClaimEligibilityCents({
      policy: activePolicy,
      incidentDate: "2026-06-10",
      incidentCategory: "collision",
      claimedAmountCents: 3_000_000 // $30,000
    });
    expect(capped.eligible).toBe(true);
    expect(capped.cappedByLimit).toBe(true);
    expect(capped.netPayableEstimateCents).toBe(2_000_000);
  });
});
