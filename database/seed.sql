-- InsureCore Synthetic Seed Data (Non-production educational dataset)
INSERT INTO users (id, email, password_hash, full_name, role, kyc_verified, phone)
VALUES
  ('11111111-1111-4111-8111-111111111101', 'alex.rivera@insurecore.demo', '$2a$10$demoHashPolicyholder', 'Alex Rivera', 'policyholder', TRUE, '+1-555-0101'),
  ('11111111-1111-4111-8111-111111111102', 'maya.chen@insurecore.demo', '$2a$10$demoHashAgent', 'Maya Chen', 'agent', TRUE, '+1-555-0102'),
  ('11111111-1111-4111-8111-111111111103', 'liam.patel@insurecore.demo', '$2a$10$demoHashUnderwriter', 'Liam Patel', 'underwriter', TRUE, '+1-555-0103'),
  ('11111111-1111-4111-8111-111111111104', 'nora.brooks@insurecore.demo', '$2a$10$demoHashClaimsOfficer', 'Nora Brooks', 'claims_officer', TRUE, '+1-555-0104'),
  ('11111111-1111-4111-8111-111111111105', 'ethan.ross@insurecore.demo', '$2a$10$demoHashFinance', 'Ethan Ross', 'finance_officer', TRUE, '+1-555-0105'),
  ('11111111-1111-4111-8111-111111111106', 'sara.admin@insurecore.demo', '$2a$10$demoHashAdmin', 'Sara Vance', 'admin', TRUE, '+1-555-0106')
ON CONFLICT (email) DO NOTHING;

INSERT INTO products (id, code, name, category, base_rate_cents, min_coverage_cents, max_coverage_cents, default_deductible_cents, rule_version, exclusions)
VALUES
  ('22222222-2222-4222-8222-222222222201', 'AUTO-SHIELD', 'Auto Shield Comprehensive', 'auto', 1450, 2500000, 25000000, 50000, '2026.2', '["racing", "dui", "commercial_rideshare_unendorsed"]'::jsonb),
  ('22222222-2222-4222-8222-222222222202', 'HEALTH-PLUS', 'HealthPlus Essential Care', 'health', 2200, 5000000, 100000000, 100000, '2026.2', '["cosmetic_elective", "experimental_non_approved"]'::jsonb),
  ('22222222-2222-4222-8222-222222222203', 'HOME-GUARD', 'HomeGuard Property Secure', 'home', 980, 10000000, 150000000, 150000, '2026.2', '["war", "intentional_damage", "unmaintained_roof_leak"]'::jsonb),
  ('22222222-2222-4222-8222-222222222204', 'LIFE-TERM20', 'LifeHorizon 20-Year Term', 'life', 650, 10000000, 200000000, 0, '2026.1', '["fraudulent_disclosure"]'::jsonb)
ON CONFLICT (code) DO NOTHING;
