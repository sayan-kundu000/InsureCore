import type { AnalyticsReport, Claim, Policy, ProductCategory } from "@/lib/types";

const RULE_TABLES: Record<
  string,
  { ratesPerThousandCents: Record<ProductCategory, number>; claimsSurchargePct: number }
> = {
  "2026.1": {
    ratesPerThousandCents: {
      auto: 1400,
      health: 2100,
      home: 950,
      life: 625,
      commercial: 1800
    },
    claimsSurchargePct: 12
  },
  "2026.2": {
    ratesPerThousandCents: {
      auto: 1450,
      health: 2200,
      home: 980,
      life: 650,
      commercial: 1920
    },
    claimsSurchargePct: 15
  }
};

export interface QuoteMathInput {
  category: ProductCategory;
  coverageAmountCents: number;
  deductibleCents: number;
  applicantAge: number;
  riskScore: number;
  priorClaimsCount: number;
  ruleVersion: string;
}

export interface QuoteMathResult {
  ruleVersion: string;
  basePremiumCents: number;
  riskMultiplier: number;
  deductibleDiscount: number;
  annualPremiumCents: number;
  monthlyPremiumCents: number;
}

/**
 * Deterministic integer-cent rating calculation matching Python Decimal engine.
 * Optionally delegates to FastAPI PYTHON_ENGINE_URL when available in local/Docker mode.
 */
export function calculateQuoteCents(input: QuoteMathInput): QuoteMathResult {
  const table = RULE_TABLES[input.ruleVersion];
  if (!table) {
    throw new Error(`Unsupported ruleVersion '${input.ruleVersion}'`);
  }
  if (input.deductibleCents >= input.coverageAmountCents) {
    throw new Error("Deductible must be strictly less than coverage amount");
  }

  const ratePerK = table.ratesPerThousandCents[input.category];
  // Base premium in cents = (coverageCents / 100000) * ratePerK
  const basePremiumCents = Math.round((input.coverageAmountCents / 100_000) * ratePerK);

  const ageLoad = input.applicantAge < 25 ? 1.18 : input.applicantAge >= 65 ? 1.12 : 1.0;
  const riskLoad = 1.0 + input.riskScore / 200;
  const priorLoad = 1.0 + input.priorClaimsCount * (table.claimsSurchargePct / 100);
  const riskMultiplier = Number((ageLoad * riskLoad * priorLoad).toFixed(4));

  const deductibleRatio = Math.min(0.2, (input.deductibleCents / input.coverageAmountCents) * 4);
  const deductibleDiscount = Number((1.0 - deductibleRatio).toFixed(4));

  const annualPremiumCents = Math.max(
    12_000,
    Math.round(basePremiumCents * riskMultiplier * deductibleDiscount)
  );
  const monthlyPremiumCents = Math.round(annualPremiumCents / 12);

  return {
    ruleVersion: input.ruleVersion,
    basePremiumCents,
    riskMultiplier,
    deductibleDiscount,
    annualPremiumCents,
    monthlyPremiumCents
  };
}

export async function calculateQuoteWithOptionalPython(input: QuoteMathInput & { productCode: string }): Promise<QuoteMathResult> {
  const pyUrl = process.env.PYTHON_ENGINE_URL;
  if (pyUrl && process.env.NODE_ENV !== "test") {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1200);
      const res = await fetch(`${pyUrl}/v1/pricing/calculate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          product_code: input.productCode,
          category: input.category,
          coverage_amount: (input.coverageAmountCents / 100).toFixed(2),
          deductible: (input.deductibleCents / 100).toFixed(2),
          applicant_age: input.applicantAge,
          risk_score: input.riskScore.toFixed(2),
          prior_claims_count: input.priorClaimsCount,
          rule_version: input.ruleVersion
        })
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        return {
          ruleVersion: data.rule_version,
          basePremiumCents: Math.round(Number(data.base_premium) * 100),
          riskMultiplier: Number(data.risk_multiplier),
          deductibleDiscount: Number(data.deductible_discount),
          annualPremiumCents: Math.round(Number(data.annual_premium) * 100),
          monthlyPremiumCents: Math.round(Number(data.monthly_premium) * 100)
        };
      }
    } catch {
      // Graceful fallback when running standalone in Next.js / Netlify
    }
  }
  return calculateQuoteCents(input);
}

export interface EligibilityCheckResult {
  eligible: boolean;
  reason: string;
  netPayableEstimateCents: number;
  deductibleAppliedCents: number;
  cappedByLimit: boolean;
}

export function evaluateClaimEligibilityCents(params: {
  policy: Policy;
  incidentDate: string;
  incidentCategory: string;
  claimedAmountCents: number;
}): EligibilityCheckResult {
  const { policy, incidentDate, incidentCategory, claimedAmountCents } = params;

  if (policy.status !== "active") {
    return {
      eligible: false,
      reason: `Policy ${policy.policyNumber} status '${policy.status}' is not active.`,
      netPayableEstimateCents: 0,
      deductibleAppliedCents: 0,
      cappedByLimit: false
    };
  }

  if (incidentDate < policy.effectiveDate || incidentDate > policy.expiryDate) {
    return {
      eligible: false,
      reason: `Incident date ${incidentDate} is outside policy coverage period [${policy.effectiveDate}..${policy.expiryDate}].`,
      netPayableEstimateCents: 0,
      deductibleAppliedCents: 0,
      cappedByLimit: false
    };
  }

  const normalizedCat = incidentCategory.trim().toLowerCase();
  const normalizedExclusions = policy.exclusions.map((e) => e.trim().toLowerCase());
  if (normalizedExclusions.includes(normalizedCat)) {
    return {
      eligible: false,
      reason: `Incident category '${incidentCategory}' is listed in policy exclusions.`,
      netPayableEstimateCents: 0,
      deductibleAppliedCents: 0,
      cappedByLimit: false
    };
  }

  if (claimedAmountCents <= policy.deductibleCents) {
    return {
      eligible: false,
      reason: `Claimed amount $${(claimedAmountCents / 100).toFixed(2)} does not exceed deductible $${(policy.deductibleCents / 100).toFixed(2)}.`,
      netPayableEstimateCents: 0,
      deductibleAppliedCents: claimedAmountCents,
      cappedByLimit: false
    };
  }

  const afterDeductible = claimedAmountCents - policy.deductibleCents;
  const cappedByLimit = afterDeductible > policy.coverageAmountCents;
  const netPayableEstimateCents = Math.min(afterDeductible, policy.coverageAmountCents);

  return {
    eligible: true,
    reason: "Claim meets active status, effective dates, exclusion rules, and deductible threshold.",
    netPayableEstimateCents,
    deductibleAppliedCents: policy.deductibleCents,
    cappedByLimit
  };
}

export function computeClaimsAnalytics(
  claims: Claim[],
  policies: Policy[],
  settledTotalCents: number
): AnalyticsReport {
  const volumesByStatus: Record<string, number> = {};
  const volumesByCategory: Record<string, number> = {};
  const policyCount: Record<string, number> = {};
  const policyMap = new Map(policies.map((p) => [p.id, p]));
  const anomalies: AnalyticsReport["anomalies"] = [];

  let totalClaimedCents = 0;
  let totalHours = 0;

  for (const c of claims) {
    volumesByStatus[c.status] = (volumesByStatus[c.status] ?? 0) + 1;
    const pol = policyMap.get(c.policyId);
    const cat = pol?.category ?? "auto";
    volumesByCategory[cat] = (volumesByCategory[cat] ?? 0) + 1;
    policyCount[c.policyId] = (policyCount[c.policyId] ?? 0) + 1;
    totalClaimedCents += c.claimedAmountCents;

    const created = Date.parse(c.createdAt);
    const updated = Date.parse(c.updatedAt);
    const hours = Math.max(1, (updated - created) / 3_600_000);
    totalHours += hours;

    if (pol) {
      const ratio = c.claimedAmountCents / pol.coverageAmountCents;
      if (ratio >= 0.85) {
        anomalies.push({
          claimId: c.claimNumber,
          policyId: pol.policyNumber,
          severity: "high",
          reason: `Claim reaches ${(ratio * 100).toFixed(1)}% of policy coverage limit.`,
          advisoryOnly: true
        });
      }
      const expDiffDays = Math.round(
        (Date.parse(pol.expiryDate) - Date.parse(c.incidentDate)) / 86_400_000
      );
      if (expDiffDays >= 0 && expDiffDays <= 7) {
        anomalies.push({
          claimId: c.claimNumber,
          policyId: pol.policyNumber,
          severity: "medium",
          reason: `Incident occurred ${expDiffDays} day(s) before policy expiry boundary.`,
          advisoryOnly: true
        });
      }
    }
  }

  for (const c of claims) {
    if ((policyCount[c.policyId] ?? 0) > 1) {
      const pol = policyMap.get(c.policyId);
      anomalies.push({
        claimId: c.claimNumber,
        policyId: pol?.policyNumber ?? c.policyId,
        severity: "high",
        reason: `Multiple claims (${policyCount[c.policyId]}) recorded against the same policy.`,
        advisoryOnly: true
      });
    }
  }

  return {
    totalClaims: claims.length,
    volumesByStatus,
    volumesByCategory,
    averageProcessingHours: claims.length ? Number((totalHours / claims.length).toFixed(2)) : 0,
    totalClaimedCents,
    totalSettledCents: settledTotalCents,
    anomalyCount: anomalies.length,
    anomalies,
    automatedDecisionMade: false,
    disclaimer:
      "Advisory analytics computed from synthetic data only. Underwriting and claim decisions are always finalized by authorized human reviewers."
  };
}
