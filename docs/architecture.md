# InsureCore System Architecture & Data Model

## 1. Modular Service Architecture

```mermaid
flowchart LR
  User["Browser (6 Roles)"] --> Web["Next.js 14 App Router (:3000)"]
  Web --> NextAPI["Next.js Route Handlers /api/v1/*"]
  Web -.-> ExpressAPI["Express.js REST API (:4000)"]
  NextAPI --> PyEngine["Python FastAPI Pricing & Analytics (:8000)"]
  ExpressAPI --> PyEngine
  NextAPI --> DB["PostgreSQL 16 / Seeded Store"]
  ExpressAPI --> DB
  ExpressAPI --> Redis["Redis 7 + BullMQ Worker"]
  NextAPI --> Sandboxes["Payment / Storage / KYC / Notify Sandboxes"]
```

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
  USERS ||--o{ QUOTES : requests
  PRODUCTS ||--o{ QUOTES : prices
  QUOTES ||--o| POLICIES : converts
  POLICIES ||--o{ ENDORSEMENTS : modifies
  POLICIES ||--o{ RENEWALS : extends
  POLICIES ||--o{ CLAIMS : covers
  CLAIMS ||--o{ CLAIM_EVIDENCE : attaches
  CLAIMS ||--o{ CLAIM_ASSESSMENTS : evaluates
  CLAIMS ||--o{ CLAIM_APPEALS : disputes
  CLAIMS ||--o| SETTLEMENTS : pays
  USERS ||--o{ AUDIT_LOGS : records
```

## 3. Claims State Machine

```mermaid
stateDiagram-v2
  [*] --> submitted : FNOL Eligible
  [*] --> completeness_failed : Ineligible / Missing Info
  submitted --> under_review : Evidence Attached
  completeness_failed --> under_review : Evidence Fixed
  under_review --> approved : Officer Approves
  under_review --> rejected : Officer Rejects
  rejected --> appealed : Policyholder Appeals
  appealed --> under_review : Overturned
  appealed --> rejected : Upheld
  approved --> settled : Finance Idempotent Payout
```

## 4. Key Architectural Trade-offs
1. **Integer-cent TypeScript + Python `Decimal` parity**: All monetary arithmetic avoids IEEE-754 floating-point drift. Local/Docker runs delegate to FastAPI (`PYTHON_ENGINE_URL`), while standalone Netlify deployments use the identical integer-cent TypeScript rating engine.
2. **PostgreSQL + Seeded Serverless Store**: Production/Docker deployments persist to PostgreSQL 16 with immutable trigger-enforced `audit_logs` and unique `idempotency_key` constraints; Netlify serverless previews run out-of-the-box via `/tmp` seeded JSON state.
3. **Advisory-Only Analytics**: The FastAPI claims analytics service computes claim volumes, cycle time, and anomaly flags purely for human review and never makes automated underwriting or payout decisions.
