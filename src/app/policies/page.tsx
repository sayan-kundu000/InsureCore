"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, SlidersHorizontal } from "lucide-react";
import { apiFetch, formatCents } from "@/lib/apiClient";
import type { Endorsement, Policy, Renewal } from "@/lib/types";
import { useAuth } from "@/components/Providers";

export default function PoliciesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [selectedPolicyId, setSelectedPolicyId] = useState("pol-1001");
  const [newCoverageDollars, setNewCoverageDollars] = useState(75000);
  const [endorseReason, setEndorseReason] = useState("Add roadside and upgraded liability coverage");
  const [message, setMessage] = useState<string | null>(null);

  const policiesQuery = useQuery({
    queryKey: ["policies", user?.role],
    enabled: !!user,
    queryFn: () =>
      apiFetch<{ policies: Policy[]; endorsements: Endorsement[]; renewals: Renewal[] }>(
        "/api/v1/policies"
      )
  });

  const endorseMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ endorsement: Endorsement }>(`/api/v1/policies/${selectedPolicyId}/endorse`, {
        method: "POST",
        body: JSON.stringify({
          reason: endorseReason,
          newCoverageAmountDollars: newCoverageDollars,
          effectiveDate: new Date().toISOString().slice(0, 10)
        })
      }),
    onSuccess: (res) => {
      setMessage(
        `Endorsement ${res.endorsement.status} (delta ${formatCents(res.endorsement.premiumDeltaCents)}).`
      );
      void queryClient.invalidateQueries({ queryKey: ["policies"] });
    },
    onError: (err: Error) => setMessage(`Error: ${err.message}`)
  });

  const renewalMutation = useMutation({
    mutationFn: (vars: { policyId: string; action: "offer" | "accept" | "decline"; renewalId?: string }) =>
      apiFetch<{ renewal: Renewal }>(`/api/v1/policies/${vars.policyId}/renew`, {
        method: "POST",
        body: JSON.stringify({ action: vars.action, renewalId: vars.renewalId })
      }),
    onSuccess: (res) => {
      setMessage(`Renewal updated: ${res.renewal.status} (new expiry ${res.renewal.proposedExpiryDate}).`);
      void queryClient.invalidateQueries({ queryKey: ["policies"] });
    },
    onError: (err: Error) => setMessage(`Error: ${err.message}`)
  });

  const policies = policiesQuery.data?.policies ?? [];
  const endorsements = policiesQuery.data?.endorsements ?? [];
  const renewals = policiesQuery.data?.renewals ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Policies, Endorsements &amp; Renewals</h1>
        <p className="text-sm text-slate-500">
          Inspect coverage boundaries, exclusions, mid-term endorsements, and annual policy renewals.
        </p>
      </div>

      {message && (
        <div role="status" className="rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-medium text-brand-900">
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          {policies.map((pol) => {
            const polRenewals = renewals.filter((r) => r.policyId === pol.id);
            return (
              <div key={pol.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-slate-900">{pol.policyNumber}</h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                          pol.status === "active"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {pol.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {pol.productName} • Holder: {pol.policyholderName} • Effective {pol.effectiveDate} to{" "}
                      {pol.expiryDate}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-slate-900">
                      Limit {formatCents(pol.coverageAmountCents)}
                    </p>
                    <p className="text-xs text-slate-500">
                      Premium {formatCents(pol.annualPremiumCents)}/yr • Deductible{" "}
                      {formatCents(pol.deductibleCents)}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                  <span className="text-slate-600">
                    Exclusions: <strong>{pol.exclusions.join(", ")}</strong>
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {user && user.role !== "policyholder" && (
                      <button
                        type="button"
                        onClick={() => renewalMutation.mutate({ policyId: pol.id, action: "offer" })}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Offer Renewal
                      </button>
                    )}
                    {polRenewals
                      .filter((r) => r.status === "offered")
                      .map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() =>
                            renewalMutation.mutate({
                              policyId: pol.id,
                              action: "accept",
                              renewalId: r.id
                            })
                          }
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-700"
                        >
                          Accept Renewal ({formatCents(r.proposedPremiumCents)})
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              endorseMutation.mutate();
            }}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
          >
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <SlidersHorizontal className="h-5 w-5 text-brand-600" />
              <h2 className="text-base font-semibold text-slate-900">Policy Endorsement</h2>
            </div>

            <div>
              <label htmlFor="endorse-policy" className="block text-xs font-semibold text-slate-600">
                Select Active Policy
              </label>
              <select
                id="endorse-policy"
                value={selectedPolicyId}
                onChange={(e) => setSelectedPolicyId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {policies
                  .filter((p) => p.status === "active")
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.policyNumber} ({formatCents(p.coverageAmountCents)})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label htmlFor="endorse-limit" className="block text-xs font-semibold text-slate-600">
                New Coverage Limit ($)
              </label>
              <input
                id="endorse-limit"
                type="number"
                min={25000}
                step={5000}
                value={newCoverageDollars}
                onChange={(e) => setNewCoverageDollars(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="endorse-reason" className="block text-xs font-semibold text-slate-600">
                Endorsement Reason
              </label>
              <textarea
                id="endorse-reason"
                rows={2}
                value={endorseReason}
                onChange={(e) => setEndorseReason(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={endorseMutation.isPending}
              className="w-full rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Submit Endorsement
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Endorsement History</h3>
            <div className="space-y-2 text-xs">
              {endorsements.map((e) => (
                <div key={e.id} className="rounded-lg bg-slate-50 p-3">
                  <p className="font-semibold text-slate-800">
                    {e.status.toUpperCase()} • New limit {formatCents(e.newCoverageAmountCents)}
                  </p>
                  <p className="text-slate-500">{e.reason}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
