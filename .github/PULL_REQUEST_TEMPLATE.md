## Change Summary
- Issue / Ticket Reference: #
- Affected Module(s): [ ] Frontend  [ ] Express API  [ ] Python Engine  [ ] DB Migrations  [ ] Security/RBAC

## Rating, Eligibility & Migration Governance Checklist
- [ ] Rating/eligibility changes increment `ruleVersion` (never mutate published rule constants silently)
- [ ] Database schema changes are added as forward-only numbered migrations in `database/migrations/`
- [ ] No secrets, tokens, or real PII added to code or test fixtures
- [ ] All `pytest`, `vitest`, and `tsc --noEmit` checks pass locally
