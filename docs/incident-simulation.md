# Assessment 15 & Capstone Challenge: Incident Simulation Runbook

## Capstone Invariant
**A claim must NEVER be approved or paid twice. Policy eligibility must be verified against effective dates, coverage limits, exclusions, and documented business rules.**

## Incident 1: Duplicate Settlement Payout Attempt
- **Symptom**: Finance client retries `POST /api/v1/claims/:id/settle` with a new idempotency key or concurrent requests race while the claim is in `approved` state.
- **Root Cause Risk**: Missing database unique constraint or atomic lock allows two payment gateway calls before `claim.status` updates to `settled`.
- **Prevention & Fix**: `settleClaimTransaction()` checks `idempotencyKey` replay first, enforces `state.settlementLocks`, checks `claim.status === "settled"` and existing `settlements` records, and wraps the mutation in `try/finally`. PostgreSQL enforces `UNIQUE (claim_id)` and `UNIQUE (idempotency_key)` on `settlements`.
- **Regression Test**: Verified in `tests/api/api.test.ts` ("blocks duplicate settlement payouts and supports idempotent key replay").

## Incident 2: Incorrect Premium from Floating-Point Drift or Mutated Rule
- **Symptom**: Rating changes unexpectedly mid-year or cents drift due to binary float math.
- **Root Cause & Prevention**: All calculations use Python `Decimal(..., ROUND_HALF_UP)` and integer cents in TypeScript, tied to explicit immutable `ruleVersion` (`2026.1` vs `2026.2`).

## Incident 3: Approving a Claim Without Verified Evidence
- **Symptom**: Claims officer attempts to approve a freshly submitted FNOL claim with zero attached evidence.
- **Prevention**: `assessClaimDecision()` returns HTTP `422 MISSING_EVIDENCE` if `evidenceCount === 0`.

## Incident 4: Unauthorized Document Access (IDOR)
- **Symptom**: An insurance agent or unrelated policyholder requests `GET /api/v1/claims/:id/evidence`.
- **Prevention**: `canAccessEvidence()` restricts evidence access strictly to the owning claimant, `claims_officer`, or `admin`, returning HTTP `403 FORBIDDEN`.

## Incident 5: Failed Claim Workflow on Expired or Excluded Policy
- **Symptom**: Claimant submits collision/racing claim on an expired policy or excluded hazard (`racing`).
- **Prevention**: `evaluateClaimEligibilityCents()` flags `eligibilityPassed = false`, sets `status = "completeness_failed"`, and blocks downstream approval (`422 RULE_VIOLATION`).
