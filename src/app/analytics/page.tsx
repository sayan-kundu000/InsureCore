"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, AlertTriangle, Info } from "lucide-react";
import { apiFetch, formatCents } from "@/lib/apiClient";
import type { AnalyticsReport } from "@/lib/types";
import { useAuth } from "@/components/Providers";

export default function AnalyticsPage() {
  const { user } = useAuth();

  const canView =
    user && ["underwriter", "claims_officer", "finance_officer", "admin"].includes(user.role);

  const query = useQuery({
    queryKey: ["analytics", user?.role],
    enabled: !!canView,
    queryFn: () => apiFetch<{ report: AnalyticsReport }>("/api/v1/analytics")
  });

  if (!canView) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        Risk analytics are restricted to Underwriter, Claims Officer, Finance Officer, and Administrator roles. Switch your role above to inspect analytics.
      </div>
    );
  }

  const report = query.data?.report;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">FastAPI Advisory Claims Analytics</h1>
        <p className="text-sm text-slate-500">
          Claim volume distribution, processing cycle times, and anomaly indicators from synthetic data.
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-brand-200 bg-brand-50 p-4 text-sm text-brand-900">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
        <div>
          <strong>Human-in-the-Loop Guarantee:</strong>{" "}
          {report?.disclaimer ??
            "Advisory analytics only. Automated models never approve or reject underwriting or claim payouts."}
        </div>
      </div>

      {report && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <span className="text-xs font-semibold uppercase text-slate-500">Total Claims</span>
              <p className="mt-2 text-2xl font-bold text-slate-900">{report.totalClaims}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <span className="text-xs font-semibold uppercase text-slate-500">Avg Processing Time</span>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {report.averageProcessingHours} hrs
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <span className="text-xs font-semibold uppercase text-slate-500">Total Claimed</span>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {formatCents(report.totalClaimedCents)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <span className="text-xs font-semibold uppercase text-slate-500">Anomalies Flagged</span>
              <p className="mt-2 text-2xl font-bold text-amber-600">{report.anomalyCount}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <Activity className="h-5 w-5 text-brand-600" />
                <h2 className="text-base font-semibold text-slate-900">Claim Volumes by Status</h2>
              </div>
              <div className="space-y-3">
                {Object.entries(report.volumesByStatus).map(([status, count]) => (
                  <div key={status} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold text-slate-700">
                      <span className="uppercase">{status.replace("_", " ")}</span>
                      <span>{count}</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-brand-600"
                        style={{
                          width: `${Math.max(10, Math.round((count / Math.max(1, report.totalClaims)) * 100))}%`
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
                <h2 className="text-base font-semibold text-slate-900">Advisory Anomaly Indicators</h2>
              </div>
              <div className="space-y-3">
                {report.anomalies.length === 0 ? (
                  <p className="text-sm text-slate-500">No anomalies detected in current dataset.</p>
                ) : (
                  report.anomalies.map((a, i) => (
                    <div
                      key={`${a.claimId}-${i}`}
                      className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between font-semibold text-amber-900">
                        <span>
                          {a.claimId} • Policy {a.policyId}
                        </span>
                        <span className="uppercase">{a.severity}</span>
                      </div>
                      <p className="mt-1 text-amber-800">{a.reason}</p>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
