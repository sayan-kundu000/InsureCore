"use client";

import React from "react";
import { BookOpen, CheckCircle2, Layers } from "lucide-react";

const ENDPOINTS = [
  { method: "POST", path: "/api/v1/auth/login", desc: "Issue signed JWT access & refresh token pair" },
  { method: "POST", path: "/api/v1/auth/session", desc: "Rotate refresh token & revoke prior token ID" },
  { method: "GET", path: "/api/v1/products", desc: "List insurance products, rule versions, and exclusions" },
  { method: "POST", path: "/api/v1/quotes", desc: "Compute Decimal-safe premium under explicit rule version" },
  { method: "POST", path: "/api/v1/policies", desc: "Issue active policy from an accepted quote" },
  { method: "POST", path: "/api/v1/policies/:id/endorse", desc: "Request or approve mid-term coverage endorsement" },
  { method: "POST", path: "/api/v1/policies/:id/renew", desc: "Offer, accept, or decline annual policy renewal" },
  { method: "POST", path: "/api/v1/claims", desc: "Submit FNOL claim with duplicate and eligibility validation" },
  { method: "POST", path: "/api/v1/claims/:id/evidence", desc: "Generate presigned storage upload and attach SHA-256 evidence" },
  { method: "POST", path: "/api/v1/claims/:id/assess", desc: "Record officer approval, rejection, or completeness request" },
  { method: "POST", path: "/api/v1/claims/:id/appeal", desc: "Submit or resolve claim appeal" },
  { method: "POST", path: "/api/v1/claims/:id/settle", desc: "Idempotent settlement payout with double-pay lock" },
  { method: "POST", path: "/api/v1/webhooks/payment", desc: "HMAC-SHA256 verified payment sandbox webhook receiver" },
  { method: "GET", path: "/api/v1/analytics", desc: "Advisory claims volume, processing time, and anomaly indicators" }
];

export default function DocsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">OpenAPI Specification &amp; Architecture</h1>
        <p className="text-sm text-slate-500">
          Contract reference for InsureCore REST APIs, Python FastAPI pricing engine, and PostgreSQL schema.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Layers className="h-4 w-4 text-brand-600" /> Next.js + Express API
          </div>
          <p className="mt-1 text-xs text-slate-600">
            App Router UI at port 3000 with Next.js Route Handlers and standalone Express API at port 4000.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <BookOpen className="h-4 w-4 text-emerald-600" /> Python FastAPI Engine
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Decimal rating calculations, eligibility boundary verification, and advisory anomaly analytics on port 8000.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <CheckCircle2 className="h-4 w-4 text-amber-600" /> PostgreSQL + Redis/BullMQ
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Immutable audit triggers, unique idempotency keys, transactional settlement locks, and retry-safe workers.
          </p>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-base font-semibold text-slate-900">REST API Endpoints (v1)</h2>
        <div className="divide-y divide-slate-100">
          {ENDPOINTS.map((ep) => (
            <div key={`${ep.method}-${ep.path}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <div className="flex items-center gap-3">
                <span className="w-16 rounded bg-brand-50 px-2 py-0.5 text-center font-mono text-xs font-bold text-brand-700">
                  {ep.method}
                </span>
                <code className="font-mono text-xs font-semibold text-slate-900">{ep.path}</code>
              </div>
              <span className="text-xs text-slate-500">{ep.desc}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
