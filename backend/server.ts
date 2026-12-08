import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import {
  appealClaimSchema,
  assessClaimSchema,
  createClaimSchema,
  createQuoteSchema,
  endorsementSchema,
  issuePolicySchema,
  loginSchema,
  renewalSchema,
  resolveAppealSchema,
  settleClaimSchema,
  uploadEvidenceSchema,
  webhookPaymentSchema
} from "../src/lib/schemas";
import type { User, UserRole } from "../src/lib/types";
import {
  canAccessClaim,
  canAccessEvidence,
  canAccessPolicy,
  hasRole,
  revokeTokenId,
  signTokenPair,
  verifyAccessToken,
  verifyRefreshToken
} from "../src/server/auth";
import { createCorrelationId, getMetrics, incrementMetric, logStructured } from "../src/server/logger";
import {
  appendAudit,
  assessClaimDecision,
  attachEvidenceToClaim,
  createQuoteRecord,
  getAnalyticsSummary,
  handlePolicyRenewal,
  issuePolicyFromQuote,
  loadState,
  processPaymentWebhook,
  requestOrApplyEndorsement,
  resetState,
  resolveClaimAppeal,
  saveState,
  settleClaimTransaction,
  submitClaimAppeal,
  submitClaimRecord
} from "../src/server/store";

interface AuthedRequest extends Request {
  authUser?: User;
  authJti?: string;
  correlationId?: string;
}

export function createExpressApp() {
  const app = express();
  app.use(helmet());
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: "2mb" }));

  app.use((req: AuthedRequest, res: Response, next: NextFunction) => {
    const cid = createCorrelationId(req.header("x-correlation-id"));
    req.correlationId = cid;
    res.setHeader("x-correlation-id", cid);
    incrementMetric("requestsTotal");
    next();
  });

  function requireAuth(roles?: UserRole[]) {
    return (req: AuthedRequest, res: Response, next: NextFunction) => {
      const cid = req.correlationId || createCorrelationId();
      const authHeader = req.header("authorization");
      const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
      if (!token) {
        incrementMetric("authFailuresTotal");
        return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Bearer token required", correlationId: cid } });
      }
      const decoded = verifyAccessToken(token);
      if (!decoded) {
        incrementMetric("authFailuresTotal");
        return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Invalid or expired token", correlationId: cid } });
      }
      const user = loadState().users.find((u) => u.id === decoded.sub);
      if (!user) {
        return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "User not found", correlationId: cid } });
      }
      if (roles && !hasRole(user.role, roles)) {
        return res.status(403).json({
          error: { code: "FORBIDDEN", message: `Role '${user.role}' cannot access this endpoint`, correlationId: cid }
        });
      }
      req.authUser = user;
      req.authJti = decoded.jti;
      return next();
    };
  }

  app.get("/health", (_req, res) => {
    const state = loadState();
    res.json({
      status: "healthy",
      service: "insurecore-express-api",
      metrics: getMetrics(),
      counts: {
        products: state.products.length,
        policies: state.policies.length,
        claims: state.claims.length
      }
    });
  });

  app.get("/ready", (_req, res) => {
    loadState();
    res.json({ ready: true });
  });

  app.post("/api/v1/auth/login", (req: AuthedRequest, res: Response) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid login payload" } });
    }
    const state = loadState();
    const user = parsed.data.demoRole
      ? state.users.find((u) => u.role === parsed.data.demoRole)
      : state.users.find((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase());
    if (!user) {
      return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Invalid credentials" } });
    }
    const tokens = signTokenPair(user);
    appendAudit(state, {
      correlationId: req.correlationId!,
      actorId: user.id,
      actorRole: user.role,
      action: "USER_LOGGED_IN",
      resourceType: "user",
      resourceId: user.id
    });
    saveState(state);
    return res.json({ user, ...tokens, correlationId: req.correlationId });
  });

  app.post("/api/v1/auth/refresh", (req: AuthedRequest, res: Response) => {
    const token = req.body?.refreshToken as string | undefined;
    if (!token) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "refreshToken required" } });
    const decoded = verifyRefreshToken(token);
    if (!decoded) return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Invalid refresh token" } });
    revokeTokenId(decoded.jti);
    const user = loadState().users.find((u) => u.id === decoded.sub);
    if (!user) return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "User not found" } });
    return res.json({ user, ...signTokenPair(user) });
  });

  app.post("/api/v1/auth/logout", requireAuth(), (req: AuthedRequest, res: Response) => {
    if (req.authJti) revokeTokenId(req.authJti);
    res.json({ ok: true, revoked: true });
  });

  app.get("/api/v1/products", (_req, res) => {
    res.json({ products: loadState().products });
  });

  app.get("/api/v1/quotes", requireAuth(), (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const quotes = loadState().quotes;
    res.json({
      quotes: user.role === "policyholder" ? quotes.filter((q) => q.applicantId === user.id) : quotes
    });
  });

  app.post("/api/v1/quotes", requireAuth(["policyholder", "agent", "underwriter", "admin"]), async (req: AuthedRequest, res: Response) => {
    const parsed = createQuoteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message } });
    }
    try {
      const quote = await createQuoteRecord({
        actor: req.authUser!,
        ...parsed.data,
        correlationId: req.correlationId!
      });
      return res.status(201).json({ quote });
    } catch (err) {
      return res.status(400).json({ error: { code: "QUOTE_ERROR", message: (err as Error).message } });
    }
  });

  app.get("/api/v1/policies", requireAuth(), (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const state = loadState();
    const policies = state.policies.filter((p) => canAccessPolicy(user, p));
    res.json({ policies });
  });

  app.post("/api/v1/policies", requireAuth(["agent", "underwriter", "admin"]), (req: AuthedRequest, res: Response) => {
    const parsed = issuePolicySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message } });
    }
    try {
      const policy = issuePolicyFromQuote({
        actor: req.authUser!,
        ...parsed.data,
        correlationId: req.correlationId!
      });
      return res.status(201).json({ policy });
    } catch (err) {
      return res.status(400).json({ error: { code: "POLICY_ERROR", message: (err as Error).message } });
    }
  });

  app.post("/api/v1/policies/:id/endorse", requireAuth(["policyholder", "agent", "underwriter", "admin"]), (req: AuthedRequest, res: Response) => {
    const parsed = endorsementSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message } });
    const policy = loadState().policies.find((p) => p.id === req.params.id);
    if (!policy) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Policy not found" } });
    if (!canAccessPolicy(req.authUser!, policy)) return res.status(403).json({ error: { code: "FORBIDDEN", message: "Forbidden" } });
    try {
      const endorsement = requestOrApplyEndorsement({ actor: req.authUser!, policyId: policy.id, ...parsed.data, correlationId: req.correlationId! });
      return res.status(201).json({ endorsement });
    } catch (err) {
      return res.status(400).json({ error: { code: "ENDORSEMENT_ERROR", message: (err as Error).message } });
    }
  });

  app.post("/api/v1/policies/:id/renew", requireAuth(["policyholder", "agent", "underwriter", "admin"]), (req: AuthedRequest, res: Response) => {
    const parsed = renewalSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message } });
    const policy = loadState().policies.find((p) => p.id === req.params.id);
    if (!policy) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Policy not found" } });
    if (!canAccessPolicy(req.authUser!, policy)) return res.status(403).json({ error: { code: "FORBIDDEN", message: "Forbidden" } });
    try {
      const renewal = handlePolicyRenewal({ actor: req.authUser!, policyId: policy.id, ...parsed.data, correlationId: req.correlationId! });
      return res.json({ renewal });
    } catch (err) {
      return res.status(400).json({ error: { code: "RENEWAL_ERROR", message: (err as Error).message } });
    }
  });

  app.get("/api/v1/claims", requireAuth(), (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const claims = loadState().claims.filter((c) => canAccessClaim(user, c));
    res.json({ claims });
  });

  app.post("/api/v1/claims", requireAuth(["policyholder", "agent", "claims_officer", "admin"]), (req: AuthedRequest, res: Response) => {
    const parsed = createClaimSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message } });
    try {
      const result = submitClaimRecord({
        actor: req.authUser!,
        ...parsed.data,
        idempotencyKey: parsed.data.idempotencyKey ?? req.header("x-idempotency-key") ?? undefined,
        correlationId: req.correlationId!
      });
      return res.status(result.deduplicated ? 200 : 201).json(result);
    } catch (err) {
      const msg = (err as Error).message;
      const code = msg.startsWith("FORBIDDEN") ? 403 : msg.startsWith("DUPLICATE") ? 409 : 400;
      return res.status(code).json({ error: { code: "CLAIM_ERROR", message: msg } });
    }
  });

  app.get("/api/v1/claims/:id/evidence", requireAuth(), (req: AuthedRequest, res: Response) => {
    const state = loadState();
    const claim = state.claims.find((c) => c.id === req.params.id);
    if (!claim) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Claim not found" } });
    if (!canAccessEvidence(req.authUser!, claim)) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Unauthorized evidence access" } });
    }
    return res.json({ evidence: state.evidence.filter((e) => e.claimId === claim.id) });
  });

  app.post("/api/v1/claims/:id/evidence", requireAuth(["policyholder", "claims_officer", "admin"]), (req: AuthedRequest, res: Response) => {
    const parsed = uploadEvidenceSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message } });
    try {
      const result = attachEvidenceToClaim({
        actor: req.authUser!,
        claimId: String(req.params.id),
        ...parsed.data,
        correlationId: req.correlationId!
      });
      return res.status(201).json(result);
    } catch (err) {
      const msg = (err as Error).message;
      return res.status(msg.startsWith("FORBIDDEN") ? 403 : 400).json({ error: { code: "EVIDENCE_ERROR", message: msg } });
    }
  });

  app.post("/api/v1/claims/:id/assess", requireAuth(["claims_officer", "underwriter", "admin"]), (req: AuthedRequest, res: Response) => {
    const parsed = assessClaimSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message } });
    try {
      const result = assessClaimDecision({ actor: req.authUser!, claimId: String(req.params.id), ...parsed.data, correlationId: req.correlationId! });
      return res.json(result);
    } catch (err) {
      const msg = (err as Error).message;
      const code = msg.startsWith("CONFLICT") ? 409 : msg.startsWith("MISSING") || msg.startsWith("RULE") ? 422 : 400;
      return res.status(code).json({ error: { code: "ASSESSMENT_ERROR", message: msg } });
    }
  });

  app.post("/api/v1/claims/:id/appeal", requireAuth(["policyholder", "agent", "admin"]), (req: AuthedRequest, res: Response) => {
    const parsed = appealClaimSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message } });
    try {
      const result = submitClaimAppeal({ actor: req.authUser!, claimId: String(req.params.id), ...parsed.data, correlationId: req.correlationId! });
      return res.status(201).json(result);
    } catch (err) {
      return res.status(400).json({ error: { code: "APPEAL_ERROR", message: (err as Error).message } });
    }
  });

  app.patch("/api/v1/claims/:id/appeal", requireAuth(["claims_officer", "underwriter", "admin"]), (req: AuthedRequest, res: Response) => {
    const parsed = resolveAppealSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message } });
    try {
      const result = resolveClaimAppeal({ actor: req.authUser!, claimId: String(req.params.id), ...parsed.data, correlationId: req.correlationId! });
      return res.json(result);
    } catch (err) {
      return res.status(400).json({ error: { code: "APPEAL_ERROR", message: (err as Error).message } });
    }
  });

  app.post("/api/v1/claims/:id/settle", requireAuth(["finance_officer", "admin"]), (req: AuthedRequest, res: Response) => {
    const parsed = settleClaimSchema.safeParse({
      idempotencyKey: req.body?.idempotencyKey ?? req.header("x-idempotency-key")
    });
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "idempotencyKey required" } });
    try {
      const result = settleClaimTransaction({
        actor: req.authUser!,
        claimId: String(req.params.id),
        idempotencyKey: parsed.data.idempotencyKey,
        correlationId: req.correlationId!
      });
      return res.status(result.idempotentReplay ? 200 : 201).json(result);
    } catch (err) {
      const msg = (err as Error).message;
      const code = msg.startsWith("DUPLICATE") || msg.startsWith("INVALID_STATE") ? 409 : 400;
      return res.status(code).json({ error: { code: "SETTLEMENT_CONFLICT", message: msg } });
    }
  });

  app.get("/api/v1/analytics", requireAuth(["underwriter", "claims_officer", "finance_officer", "admin"]), (_req, res) => {
    res.json({ report: getAnalyticsSummary() });
  });

  app.get("/api/v1/audit", requireAuth(["underwriter", "claims_officer", "finance_officer", "admin"]), (_req, res) => {
    res.json({ auditLogs: loadState().auditLogs });
  });

  app.post("/api/v1/webhooks/payment", (req: AuthedRequest, res: Response) => {
    const parsed = webhookPaymentSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid webhook payload" } });
    try {
      const result = processPaymentWebhook({
        payload: parsed.data,
        signatureHeader: req.header("x-insurecore-signature") ?? null,
        correlationId: req.correlationId!
      });
      return res.status(result.deduplicated ? 200 : 202).json(result);
    } catch (err) {
      const msg = (err as Error).message;
      return res.status(msg.startsWith("INVALID_SIGNATURE") ? 401 : 400).json({ error: { code: "WEBHOOK_ERROR", message: msg } });
    }
  });

  app.post("/api/v1/admin/reset", requireAuth(["admin"]), (_req, res) => {
    const s = resetState();
    res.json({ reset: true, policies: s.policies.length, claims: s.claims.length });
  });

  app.use((err: Error, req: AuthedRequest, res: Response, _next: NextFunction) => {
    logStructured("error", "unhandled_express_error", { correlationId: req.correlationId, message: err.message });
    res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Unexpected internal server error" } });
  });

  return app;
}

if (require.main === module) {
  const port = Number(process.env.API_PORT || 4000);
  const app = createExpressApp();
  const server = app.listen(port, () => {
    logStructured("info", "express_started", { port });
  });
  process.on("SIGTERM", () => {
    server.close(() => process.exit(0));
  });
}
