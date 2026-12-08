# InsureCore — 15 Mandatory Assessments Mapping

| # | Assessment | Implementation Evidence | Verification |
|---|------------|-------------------------|--------------|
| 01 | Insurance frontend | `src/app/` (Overview, Quotes, Policies, Claims, Analytics, Audit, Docs) with 6-role session switcher | `tests/unit/ui.test.tsx` |
| 02 | Insurance backend APIs | `src/app/api/v1/*` and `backend/server.ts` covering quotes, policy issue, renewal, endorsement, claims, evidence, assessment, appeal, settlement | `tests/api/api.test.ts` |
| 03 | Insurance database | `database/migrations/001_initial_schema.sql`, `002_audit_and_idempotency.sql`, `database/seed.sql`, `src/server/store.ts` | Constraint & idempotency tests |
| 04 | Insurance access security | `src/server/auth.ts` JWT + refresh revocation + RBAC + record-level ownership + field masking | `tests/api/api.test.ts` |
| 05 | Python premium & eligibility engine | `python_service/app/pricing_engine.py` (`Decimal` + `2026.1`/`2026.2` rule versions) + `benchmark.py` | `python_service/tests/test_engine.py` |
| 06 | FastAPI claims analytics | `python_service/app/analytics.py` (`automated_decision_made=False`) + `src/app/analytics/page.tsx` | `python_service/tests/test_engine.py` |
| 07 | Claims workflow engine | `src/server/store.ts` state machine (`submitted -> under_review -> approved -> settled`, appeals, completeness checks) | `tests/api/api.test.ts` |
| 08 | Insurance integrations | `src/server/integrations.ts` (Payment sandbox, storage presign, KYC mock, email/SMS, HMAC-SHA256 webhooks) | `tests/api/api.test.ts` |
| 09 | Docker insurance stack | `Dockerfile`, `backend/Dockerfile`, `python_service/Dockerfile`, `docker-compose.yml` | `docker compose config` |
| 10 | Git change governance | `.github/CODEOWNERS`, `.github/PULL_REQUEST_TEMPLATE.md`, rule versioning policy | Repo files |
| 11 | Insurance CI/CD | `.github/workflows/ci.yml` (pytest, vitest, typecheck, next build, npm audit, docker compose, approval gate) | GitHub Actions YAML |
| 12 | Claims & policy testing | Policy expiry, exclusions, coverage cap, duplicate claims, concurrent/double settlement, document ACL | `tests/api/api.test.ts` |
| 13 | Insurance API documentation | `docs/openapi.yaml`, `docs/InsureCore.postman_collection.json`, `src/app/docs/page.tsx` | Spec & UI |
| 14 | Insurance deployment | `netlify.toml` HTTPS deployment + `database/backup_restore.sh` + `/api/health` | Live Netlify URL & health probe |
| 15 | Insurance incident simulation | `docs/incident-simulation.md` + regression tests covering all 5 failure scenarios | `tests/api/api.test.ts` |
