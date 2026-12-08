"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, FileText, ShieldAlert, TrendingUp } from "lucide-react";
import { apiFetch, formatCents } from "@/lib/apiClient";
import type { AnalyticsReport, AuditLog, Claim, Policy, Product, Quote } from "@/lib/types";
import { useAuth } from "@/components/Providers";

export default function OverviewPage() {
  const { user } = useAuth();

  const productsQuery = useQuery({
    queryKey: ["products"],
    queryFn: () => apiFetch<{ products: Product[] }>("/api/v1/products")
  });

  const policiesQuery = useQuery({
    queryKey: ["policies", user?.role],
    enabled: !!user,
    queryFn: () => apiFetch<{ policies: Policy[] }>("/api/v1/policies")
  });

  const quotesQuery = useQuery({
    queryKey: ["quotes", user?.role],
    enabled: !!user,
    queryFn: () => apiFetch<{ quotes: Quote[] }>("/api/v1/quotes")
  });

  const claimsQuery = useQuery({
    queryKey: ["claims", user?.role],
    enabled: !!user,
    queryFn: () => apiFetch<{ claims: Claim[] }>("/api/v1/claims")
  });

  const canAudit =
    user && ["underwriter", "claims_officer", "finance_officer", "admin"].includes(user.role);

  const analyticsQuery = useQuery({
    queryKey: ["analytics", user?.role],
    enabled: !!canAudit,
    queryFn: () => apiFetch<{ report: AnalyticsReport }>("/api/v1/analytics")
  });

  const auditQuery = useQuery({
    queryKey: ["audit", user?.role],
    enabled: !!canAudit,
    queryFn: () => apiFetch<{ auditLogs: AuditLog[] }>("/api/v1/audit?limit=6")
  });

  const policies = policiesQuery.data?.policies ?? [];
  const claims = claimsQuery.data?.claims ?? [];
  const quotes = quotesQuery.data?.quotes ?? [];
  const products = productsQuery.data?.products ?? [];
  const report = analyticsQuery.data?.report;

  const activePolicies = policies.filter((p) => p.status === "active").length;
  const pendingClaims = claims.filter((c) => ["submitted", "under_review", "appealed"].includes(c.status)).length;
  const totalCoverage = policies
    .filter((p) => p.status === "active")
    .reduce((acc, p) => acc + p.coverageAmountCents, 0);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-gradient-to-r from-brand-900 via-brand-700 to-brand-600 p-6 text-white shadow-md">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-100">
              InsureCore Operations Workspace
            </p>
            <h1 className="text-2xl font-bold tracking-tight">
              Welcome back, {user?.fullName ?? "Operator"}
            </h1>
            <p className="max-w-2xl text-sm text-brand-100">
              Manage insurance quotes, policy issuance, mid-term endorsements, renewals, FNOL claims,
              evidence verification, appeals, and idempotent financial settlements with an immutable
              audit trail.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/quotes"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-brand-700 shadow-sm hover:bg-brand-50"
            >
              Calculate Quote <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/claims"
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-900/40 px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/25 hover:bg-brand-900/60"
            >
              Review Claims
            </Link>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase">Active Policies</span>
            <FileText className="h-4 w-4 text-brand-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{activePolicies}</p>
          <p className="mt-1 text-xs text-slate-500">
            Total coverage {formatCents(totalCoverage)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase">Quoted Offers</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{quotes.length}</p>
          <p className="mt-1 text-xs text-slate-500">
            Across {products.length} insurance products
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase">Open Claims</span>
            <ShieldAlert className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{pendingClaims}</p>
          <p className="mt-1 text-xs text-slate-500">{claims.length} total claims visible</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase">Settled Payouts</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {report ? formatCents(report.totalSettledCents) : "$850.00"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {report ? `${report.anomalyCount} advisory anomalies` : "Idempotency enforced"}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Active Insurance Products</h2>
            <Link href="/quotes" className="text-xs font-medium text-brand-600 hover:underline">
              Open Quote Wizard
            </Link>
          </div>
          <div className="space-y-3">
            {products.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-4 py-3"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">{p.name}</p>
                  <p className="text-xs text-slate-500">
                    Code: {p.code} • Rule v{p.ruleVersion} • Exclusions: {p.exclusions.join(", ")}
                  </p>
                </div>
                <span className="rounded-md bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
                  {formatCents(p.baseRateCents)} / $1k
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Claims &amp; Audit Events</h2>
            <Link href="/claims" className="text-xs font-medium text-brand-600 hover:underline">
              Manage Claims
            </Link>
          </div>
          <div className="space-y-3">
            {claims.slice(0, 3).map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-4 py-3"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {c.claimNumber} — {c.incidentCategory}
                  </p>
                  <p className="text-xs text-slate-500">
                    Policy {c.policyNumber} • Claimed {formatCents(c.claimedAmountCents)}
                  </p>
                </div>
                <span className="rounded-full bg-slate-200 px-2.5 py-1 text-xs font-semibold uppercase text-slate-800">
                  {c.status.replace("_", " ")}
                </span>
              </div>
            ))}
            {canAudit && auditQuery.data?.auditLogs.slice(0, 2).map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between rounded-lg border border-dashed border-slate-200 px-4 py-2 text-xs text-slate-600"
              >
                <span>
                  <strong className="text-slate-800">{log.action}</strong> ({log.resourceType}:{" "}
                  {log.resourceId})
                </span>
                <span>{log.actorRole}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
