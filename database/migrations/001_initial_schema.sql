-- InsureCore Migration 001: Core Insurance Schema
-- PostgreSQL 16+

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name VARCHAR(200) NOT NULL,
  role VARCHAR(40) NOT NULL CHECK (
    role IN ('policyholder', 'agent', 'underwriter', 'claims_officer', 'finance_officer', 'admin')
  ),
  kyc_verified BOOLEAN NOT NULL DEFAULT FALSE,
  phone VARCHAR(40),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  category VARCHAR(40) NOT NULL CHECK (category IN ('auto', 'health', 'home', 'life', 'commercial')),
  base_rate_cents BIGINT NOT NULL CHECK (base_rate_cents > 0),
  min_coverage_cents BIGINT NOT NULL CHECK (min_coverage_cents > 0),
  max_coverage_cents BIGINT NOT NULL CHECK (max_coverage_cents >= min_coverage_cents),
  default_deductible_cents BIGINT NOT NULL CHECK (default_deductible_cents >= 0),
  rule_version VARCHAR(32) NOT NULL,
  exclusions JSONB NOT NULL DEFAULT '[]'::jsonb,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_number VARCHAR(40) NOT NULL UNIQUE,
  product_id UUID NOT NULL REFERENCES products(id),
  applicant_id UUID NOT NULL REFERENCES users(id),
  agent_id UUID REFERENCES users(id),
  coverage_amount_cents BIGINT NOT NULL CHECK (coverage_amount_cents > 0),
  deductible_cents BIGINT NOT NULL CHECK (deductible_cents >= 0),
  risk_score NUMERIC(5,2) NOT NULL CHECK (risk_score >= 0 AND risk_score <= 100),
  annual_premium_cents BIGINT NOT NULL CHECK (annual_premium_cents > 0),
  monthly_premium_cents BIGINT NOT NULL CHECK (monthly_premium_cents > 0),
  rule_version VARCHAR(32) NOT NULL,
  status VARCHAR(30) NOT NULL CHECK (status IN ('draft', 'quoted', 'accepted', 'expired', 'declined')),
  valid_until DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_number VARCHAR(40) NOT NULL UNIQUE,
  quote_id UUID REFERENCES quotes(id),
  product_id UUID NOT NULL REFERENCES products(id),
  policyholder_id UUID NOT NULL REFERENCES users(id),
  agent_id UUID REFERENCES users(id),
  underwriter_id UUID REFERENCES users(id),
  coverage_amount_cents BIGINT NOT NULL CHECK (coverage_amount_cents > 0),
  deductible_cents BIGINT NOT NULL CHECK (deductible_cents >= 0),
  annual_premium_cents BIGINT NOT NULL CHECK (annual_premium_cents > 0),
  rule_version VARCHAR(32) NOT NULL,
  status VARCHAR(30) NOT NULL CHECK (status IN ('pending_underwriting', 'active', 'expired', 'cancelled')),
  effective_date DATE NOT NULL,
  expiry_date DATE NOT NULL,
  exclusions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (expiry_date > effective_date)
);

CREATE TABLE IF NOT EXISTS endorsements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_id UUID NOT NULL REFERENCES policies(id) ON DELETE CASCADE,
  requested_by UUID NOT NULL REFERENCES users(id),
  approved_by UUID REFERENCES users(id),
  reason TEXT NOT NULL,
  new_coverage_amount_cents BIGINT NOT NULL CHECK (new_coverage_amount_cents > 0),
  premium_delta_cents BIGINT NOT NULL,
  status VARCHAR(30) NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  effective_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS renewals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_id UUID NOT NULL REFERENCES policies(id) ON DELETE CASCADE,
  proposed_premium_cents BIGINT NOT NULL CHECK (proposed_premium_cents > 0),
  proposed_expiry_date DATE NOT NULL,
  rule_version VARCHAR(32) NOT NULL,
  status VARCHAR(30) NOT NULL CHECK (status IN ('offered', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_number VARCHAR(40) NOT NULL UNIQUE,
  policy_id UUID NOT NULL REFERENCES policies(id),
  claimant_id UUID NOT NULL REFERENCES users(id),
  assigned_officer_id UUID REFERENCES users(id),
  incident_date DATE NOT NULL,
  incident_category VARCHAR(80) NOT NULL,
  description TEXT NOT NULL,
  claimed_amount_cents BIGINT NOT NULL CHECK (claimed_amount_cents > 0),
  approved_amount_cents BIGINT CHECK (approved_amount_cents >= 0),
  status VARCHAR(40) NOT NULL CHECK (
    status IN ('submitted', 'completeness_failed', 'under_review', 'approved', 'rejected', 'appealed', 'settled')
  ),
  eligibility_passed BOOLEAN NOT NULL DEFAULT FALSE,
  eligibility_reason TEXT,
  idempotency_key VARCHAR(128) UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS claim_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES users(id),
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  storage_key TEXT NOT NULL,
  checksum_sha256 VARCHAR(64) NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS claim_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
  officer_id UUID NOT NULL REFERENCES users(id),
  decision VARCHAR(30) NOT NULL CHECK (decision IN ('request_info', 'approve', 'reject')),
  recommended_payout_cents BIGINT NOT NULL CHECK (recommended_payout_cents >= 0),
  anomaly_score NUMERIC(5,2) NOT NULL DEFAULT 0,
  notes TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS claim_appeals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
  appellant_id UUID NOT NULL REFERENCES users(id),
  reviewed_by UUID REFERENCES users(id),
  reason TEXT NOT NULL,
  status VARCHAR(30) NOT NULL CHECK (status IN ('pending', 'upheld', 'overturned')),
  resolution_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL UNIQUE REFERENCES claims(id),
  finance_officer_id UUID NOT NULL REFERENCES users(id),
  payout_amount_cents BIGINT NOT NULL CHECK (payout_amount_cents > 0),
  idempotency_key VARCHAR(128) NOT NULL UNIQUE,
  payment_reference VARCHAR(120) NOT NULL UNIQUE,
  status VARCHAR(30) NOT NULL CHECK (status IN ('pending', 'paid', 'failed')),
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_quotes_applicant ON quotes(applicant_id);
CREATE INDEX idx_policies_holder ON policies(policyholder_id);
CREATE INDEX idx_policies_status_dates ON policies(status, effective_date, expiry_date);
CREATE INDEX idx_claims_policy ON claims(policy_id);
CREATE INDEX idx_claims_status ON claims(status);
CREATE INDEX idx_evidence_claim ON claim_evidence(claim_id);
