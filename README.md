# InsureCore — Digital Insurance Policy, Underwriting & Claims Management Platform

**InsureCore** is a modular, full-stack insurance operations platform covering quotes, product catalogs, policy issuance, mid-term endorsements, renewals, FNOL claims, document evidence, officer assessments, appeals, idempotent financial settlements, advisory risk analytics, and immutable audit trails.

## Architecture Overview

- **Frontend**: Next.js 14 App Router, React 18, TypeScript, Tailwind CSS, TanStack Query, Zod (`http://localhost:3000`)
- **Core Backend**: Express.js REST API (`backend/server.ts`, `:4000`) + Next.js Route Handlers (`/api/v1/*`)
- **Python Pricing & Analytics Service**: FastAPI + Pydantic + `Decimal` rating engine (`python_service/`, `:8000`)
- **Database & Jobs**: PostgreSQL 16 schema + immutable triggers (`database/migrations/`), Redis 7 + BullMQ worker (`backend/worker.ts`), with deterministic seeded storage for zero-config previews and Netlify deployment
- **Testing & DevOps**: Vitest, React Testing Library, Supertest, pytest + HTTPX, Docker Compose, GitHub Actions CI/CD

## Prerequisites

- Node.js 22+ and npm 10+
- Python 3.12+ (`pip install -r python_service/requirements.txt`)
- Optional for containerized DB/Redis: Docker & Docker Compose

## Local Setup & Running on `localhost:3000`

```bash
cp .env.example .env
npm install
npm run seed
npm run dev          # Starts Next.js + Route Handlers on http://localhost:3000
```

Run the full 3-service stack locally:
```bash
npm run dev:all      # Next.js (:3000) + Express API (:4000)
uvicorn app.main:app --app-dir python_service --port 8000
```

Or launch all 6 containers (PostgreSQL, Redis, FastAPI, Express, Worker, Next.js):
```bash
docker compose up --build
```

## Testing & Benchmarks

```bash
npm run typecheck
npm test
PYTHONPATH=python_service python -m pytest python_service/tests/test_engine.py -v
PYTHONPATH=python_service python python_service/benchmark.py
```

## Database Migrations, Backup & Restore Drill

```bash
psql "$DATABASE_URL" -f database/migrations/001_initial_schema.sql
psql "$DATABASE_URL" -f database/migrations/002_audit_and_idempotency.sql
psql "$DATABASE_URL" -f database/seed.sql
bash database/backup_restore.sh
```

## Known Limitations & Educational Scope

- Synthetic non-production customer, policy, and claim data only.
- Payment gateway, object storage presigning, KYC identity verification, and email/SMS delivery operate in sandbox mode.
- On serverless Netlify previews without an external `DATABASE_URL`, state resets across cold starts in `/tmp/insurecore-state.json`; use Docker PostgreSQL for durable persistence.
