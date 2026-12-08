import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createExpressApp } from "../../backend/server";
import { resetState } from "../../src/server/store";
import { signWebhookPayload } from "../../src/server/integrations";

const app = createExpressApp();

async function loginAs(demoRole: string): Promise<string> {
  const res = await request(app)
    .post("/api/v1/auth/login")
    .send({ email: `${demoRole}@insurecore.demo`, demoRole });
  expect(res.status).toBe(200);
  return res.body.accessToken as string;
}

describe("InsureCore Express API & Security End-to-End", () => {
  beforeEach(() => {
    resetState();
  });

  it("enforces RBAC, token refresh rotation, and record-level evidence permissions", async () => {
    const unauth = await request(app).get("/api/v1/policies");
    expect(unauth.status).toBe(401);

    const agentToken = await loginAs("agent");
    const forbiddenEvidence = await request(app)
      .get("/api/v1/claims/clm-1001/evidence")
      .set("Authorization", `Bearer ${agentToken}`);
    expect(forbiddenEvidence.status).toBe(403);

    const holderLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "alex.rivera@insurecore.demo", demoRole: "policyholder" });
    const refreshed = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: holderLogin.body.refreshToken });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.accessToken).toBeTruthy();

    // Old refresh token is revoked after rotation
    const replayRefresh = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: holderLogin.body.refreshToken });
    expect(replayRefresh.status).toBe(401);
  });

  it("runs quote -> policy issue -> endorsement -> renewal workflow", async () => {
    const agentToken = await loginAs("agent");
    const holderToken = await loginAs("policyholder");

    const quoteRes = await request(app)
      .post("/api/v1/quotes")
      .set("Authorization", `Bearer ${agentToken}`)
      .send({
        productId: "22222222-2222-4222-8222-222222222201",
        coverageAmountDollars: 60000,
        deductibleDollars: 1000,
        applicantAge: 30,
        riskScore: 15,
        priorClaimsCount: 0,
        ruleVersion: "2026.2"
      });
    expect(quoteRes.status).toBe(201);

    const issueRes = await request(app)
      .post("/api/v1/policies")
      .set("Authorization", `Bearer ${agentToken}`)
      .send({ quoteId: quoteRes.body.quote.id, effectiveDate: "2026-12-01", termMonths: 12 });
    expect(issueRes.status).toBe(201);
    const policyId = issueRes.body.policy.id as string;

    const endorseRes = await request(app)
      .post(`/api/v1/policies/${policyId}/endorse`)
      .set("Authorization", `Bearer ${agentToken}`)
      .send({ reason: "Increase limit", newCoverageAmountDollars: 80000, effectiveDate: "2026-12-05" });
    expect(endorseRes.status).toBe(201);

    const renewOffer = await request(app)
      .post(`/api/v1/policies/${policyId}/renew`)
      .set("Authorization", `Bearer ${agentToken}`)
      .send({ action: "offer" });
    expect(renewOffer.status).toBe(200);

    const renewAccept = await request(app)
      .post(`/api/v1/policies/${policyId}/renew`)
      .set("Authorization", `Bearer ${holderToken}`)
      .send({ action: "accept", renewalId: renewOffer.body.renewal.id });
    expect(renewAccept.status).toBe(200);
    expect(renewAccept.body.renewal.status).toBe("accepted");
  });

  it("prevents missing-evidence approval, duplicate claims, and double settlements (Capstone Guard)", async () => {
    const holderToken = await loginAs("policyholder");
    const officerToken = await loginAs("claims_officer");
    const financeToken = await loginAs("finance_officer");

    // 1. Submit new FNOL claim
    const claimRes = await request(app)
      .post("/api/v1/claims")
      .set("Authorization", `Bearer ${holderToken}`)
      .send({
        policyId: "pol-1001",
        incidentDate: "2026-12-03",
        incidentCategory: "collision",
        description: "Side door dent in parking structure",
        claimedAmountDollars: 2500
      });
    expect(claimRes.status).toBe(201);
    const claimId = claimRes.body.claim.id as string;

    // 2. Duplicate claim content blocked
    const dupClaim = await request(app)
      .post("/api/v1/claims")
      .set("Authorization", `Bearer ${holderToken}`)
      .send({
        policyId: "pol-1001",
        incidentDate: "2026-12-03",
        incidentCategory: "collision",
        description: "Side door dent in parking structure",
        claimedAmountDollars: 2500
      });
    expect(dupClaim.status).toBe(409);

    // 3. Approving without evidence is blocked (422)
    const noEvAssess = await request(app)
      .post(`/api/v1/claims/${claimId}/assess`)
      .set("Authorization", `Bearer ${officerToken}`)
      .send({ decision: "approve", recommendedPayoutDollars: 1500, notes: "Trying without docs" });
    expect(noEvAssess.status).toBe(422);

    // 4. Attach evidence -> approve -> settle -> block second payout!
    const evRes = await request(app)
      .post(`/api/v1/claims/${claimId}/evidence`)
      .set("Authorization", `Bearer ${holderToken}`)
      .send({ fileName: "invoice.pdf", mimeType: "application/pdf", sizeBytes: 120000 });
    expect(evRes.status).toBe(201);

    const approveRes = await request(app)
      .post(`/api/v1/claims/${claimId}/assess`)
      .set("Authorization", `Bearer ${officerToken}`)
      .send({ decision: "approve", recommendedPayoutDollars: 1500, notes: "Evidence verified" });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.claim.status).toBe("approved");

    // Policyholder cannot settle
    const holderSettle = await request(app)
      .post(`/api/v1/claims/${claimId}/settle`)
      .set("Authorization", `Bearer ${holderToken}`)
      .send({ idempotencyKey: "k-holder-1" });
    expect(holderSettle.status).toBe(403);

    // First finance settlement succeeds
    const settle1 = await request(app)
      .post(`/api/v1/claims/${claimId}/settle`)
      .set("Authorization", `Bearer ${financeToken}`)
      .send({ idempotencyKey: "k-fin-1" });
    expect(settle1.status).toBe(201);
    expect(settle1.body.claim.status).toBe("settled");

    // Same idempotency key replays safely without paying twice
    const replay = await request(app)
      .post(`/api/v1/claims/${claimId}/settle`)
      .set("Authorization", `Bearer ${financeToken}`)
      .send({ idempotencyKey: "k-fin-1" });
    expect(replay.status).toBe(200);
    expect(replay.body.idempotentReplay).toBe(true);

    // Different idempotency key on already-settled claim is strictly blocked (409)
    const doublePay = await request(app)
      .post(`/api/v1/claims/${claimId}/settle`)
      .set("Authorization", `Bearer ${financeToken}`)
      .send({ idempotencyKey: "k-fin-2" });
    expect(doublePay.status).toBe(409);
  });

  it("verifies HMAC-SHA256 webhook signatures and rejects forged payloads", async () => {
    const payload = {
      eventId: "evt_test_01",
      provider: "pay-sandbox",
      settlementId: "set-1003",
      status: "paid",
      amountCents: 85000
    };
    const bad = await request(app)
      .post("/api/v1/webhooks/payment")
      .set("x-insurecore-signature", "deadbeef")
      .send(payload);
    expect(bad.status).toBe(401);

    const sig = signWebhookPayload(payload);
    const ok = await request(app)
      .post("/api/v1/webhooks/payment")
      .set("x-insurecore-signature", sig)
      .send(payload);
    expect(ok.status).toBe(202);

    const dup = await request(app)
      .post("/api/v1/webhooks/payment")
      .set("x-insurecore-signature", sig)
      .send(payload);
    expect(dup.status).toBe(200);
    expect(dup.body.deduplicated).toBe(true);
  });
});
