"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcw, ShieldCheck, Webhook } from "lucide-react";
import { apiFetch } from "@/lib/apiClient";
import type { AuditLog, WebhookEvent } from "@/lib/types";
import { useAuth } from "@/components/Providers";

export default function AuditPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const canView =
    user && ["underwriter", "claims_officer", "finance_officer", "admin"].includes(user.role);

  const auditQuery = useQuery({
    queryKey: ["audit", user?.role],
    enabled: !!canView,
    queryFn: () =>
      apiFetch<{ auditLogs: AuditLog[]; webhookEvents: WebhookEvent[] }>("/api/v1/audit?limit=40")
  });

  const webhookTestMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ event: WebhookEvent }>("/api/v1/webhooks/payment", {
        method: "PUT",
        body: JSON.stringify({
          eventId: `evt_${Date.now()}`,
          provider: "pay-sandbox",
          settlementId: "set-1003",
          status: "paid",
          amountCents: 85000
        })
      }),
    onSuccess: (res) => {
      setStatusMsg(`HMAC-SHA256 verified webhook recorded: ${res.event.eventId}`);
      void queryClient.invalidateQueries({ queryKey: ["audit"] });
    },
    onError: (err: Error) => setStatusMsg(`Webhook error: ${err.message}`)
  });

  const resetMutation = useMutation({
    mutationFn: () => apiFetch("/api/v1/admin/reset", { method: "POST" }),
    onSuccess: () => {
      setStatusMsg("Synthetic seed dataset restored.");
      void queryClient.invalidateQueries();
    },
    onError: (err: Error) => setStatusMsg(`Reset error: ${err.message}`)
  });

  if (!canView) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        Immutable audit logs are restricted to authorized operational roles. Switch to Admin, Finance Officer, Claims Officer, or Underwriter.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Immutable Audit Trail &amp; Integrations</h1>
          <p className="text-sm text-slate-500">
            Append-only action history with correlation IDs, HMAC webhook verification, and sandbox controls.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(user?.role === "admin" || user?.role === "finance_officer") && (
            <button
              type="button"
              onClick={() => webhookTestMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Webhook className="h-4 w-4 text-brand-600" /> Test Signed Webhook
            </button>
          )}
          {user?.role === "admin" && (
            <button
              type="button"
              onClick={() => resetMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <RotateCcw className="h-4 w-4" /> Reset Synthetic Seed
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div role="status" className="rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-medium text-brand-900">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        {[
          { title: "Payment Sandbox", detail: "HMAC-SHA256 & idempotent payout keys" },
          { title: "Object Storage Mock", detail: "Presigned upload & SHA-256 checksums" },
          { title: "Identity KYC Mock", detail: "Synthetic applicant verification" },
          { title: "Email/SMS Sandbox", detail: "Retry-safe async notification jobs" }
        ].map((box) => (
          <div key={box.title} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
              <ShieldCheck className="h-4 w-4" /> ACTIVE SANDBOX
            </div>
            <p className="mt-1 text-sm font-bold text-slate-900">{box.title}</p>
            <p className="text-xs text-slate-500">{box.detail}</p>
          </div>
        ))}
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-base font-semibold text-slate-900">Append-Only Audit Log</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 uppercase text-slate-500">
                <th className="py-2 pr-3">ID</th>
                <th className="py-2 pr-3">Correlation ID</th>
                <th className="py-2 pr-3">Actor Role</th>
                <th className="py-2 pr-3">Action</th>
                <th className="py-2 pr-3">Resource</th>
                <th className="py-2">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(auditQuery.data?.auditLogs ?? []).map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 pr-3 font-mono text-slate-500">#{log.id}</td>
                  <td className="py-2.5 pr-3 font-mono text-slate-700">{log.correlationId}</td>
                  <td className="py-2.5 pr-3 font-semibold text-slate-800">{log.actorRole}</td>
                  <td className="py-2.5 pr-3 font-semibold text-brand-700">{log.action}</td>
                  <td className="py-2.5 pr-3 text-slate-600">
                    {log.resourceType}:{log.resourceId}
                  </td>
                  <td className="py-2.5 text-slate-500">{log.createdAt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
