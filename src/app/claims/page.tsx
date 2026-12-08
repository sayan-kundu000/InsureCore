"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Banknote, ClipboardCheck, FileUp, Scale } from "lucide-react";
import { apiFetch, formatCents } from "@/lib/apiClient";
import type { Claim, ClaimAppeal, ClaimAssessment, ClaimEvidence, Policy, Settlement } from "@/lib/types";
import { useAuth } from "@/components/Providers";

export default function ClaimsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [policyId, setPolicyId] = useState("pol-1001");
  const [incidentDate, setIncidentDate] = useState("2026-12-01");
  const [incidentCategory, setIncidentCategory] = useState("collision");
  const [claimedAmountDollars, setClaimedAmountDollars] = useState(3200);
  const [description, setDescription] = useState("Minor intersection side-panel collision repair invoice");
  const [selectedClaimId, setSelectedClaimId] = useState<string>("clm-1001");
  const [evidenceFile, setEvidenceFile] = useState("repair_invoice_2026.pdf");
  const [assessNotes, setAssessNotes] = useState("Verified repair estimate and police report.");
  const [appealReason, setAppealReason] = useState("Additional diagnostic documentation uploaded for reconsideration.");
  const [feedback, setFeedback] = useState<string | null>(null);

  const policiesQuery = useQuery({
    queryKey: ["policies", user?.role],
    enabled: !!user,
    queryFn: () => apiFetch<{ policies: Policy[] }>("/api/v1/policies")
  });

  const claimsQuery = useQuery({
    queryKey: ["claims", user?.role],
    enabled: !!user,
    queryFn: () =>
      apiFetch<{
        claims: Claim[];
        evidence: ClaimEvidence[];
        assessments: ClaimAssessment[];
        appeals: ClaimAppeal[];
        settlements: Settlement[];
      }>("/api/v1/claims")
  });

  const submitClaimMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ claim: Claim }>("/api/v1/claims", {
        method: "POST",
        body: JSON.stringify({
          policyId,
          incidentDate,
          incidentCategory,
          description,
          claimedAmountDollars,
          idempotencyKey: `ui-${policyId}-${incidentDate}-${claimedAmountDollars}`
        })
      }),
    onSuccess: (res) => {
      setSelectedClaimId(res.claim.id);
      setFeedback(`Claim ${res.claim.claimNumber} created (${res.claim.status}).`);
      void queryClient.invalidateQueries({ queryKey: ["claims"] });
    },
    onError: (err: Error) => setFeedback(`Error: ${err.message}`)
  });

  const uploadEvidenceMutation = useMutation({
    mutationFn: (claimId: string) =>
      apiFetch<{ evidence: ClaimEvidence }>(`/api/v1/claims/${claimId}/evidence`, {
        method: "POST",
        body: JSON.stringify({
          fileName: evidenceFile,
          mimeType: "application/pdf",
          sizeBytes: 184320
        })
      }),
    onSuccess: () => {
      setFeedback("Evidence uploaded to presigned sandbox storage and verified.");
      void queryClient.invalidateQueries({ queryKey: ["claims"] });
    },
    onError: (err: Error) => setFeedback(`Error: ${err.message}`)
  });

  const assessMutation = useMutation({
    mutationFn: (vars: { claimId: string; decision: "approve" | "reject" | "request_info"; payoutDollars: number }) =>
      apiFetch<{ claim: Claim }>(`/api/v1/claims/${vars.claimId}/assess`, {
        method: "POST",
        body: JSON.stringify({
          decision: vars.decision,
          recommendedPayoutDollars: vars.payoutDollars,
          notes: assessNotes
        })
      }),
    onSuccess: (res) => {
      setFeedback(`Claim ${res.claim.claimNumber} transitioned to ${res.claim.status}.`);
      void queryClient.invalidateQueries({ queryKey: ["claims"] });
    },
    onError: (err: Error) => setFeedback(`Error: ${err.message}`)
  });

  const settleMutation = useMutation({
    mutationFn: (claimId: string) =>
      apiFetch<{ settlement: Settlement; idempotentReplay: boolean }>(
        `/api/v1/claims/${claimId}/settle`,
        {
          method: "POST",
          body: JSON.stringify({ idempotencyKey: `settle-${claimId}-v1` })
        }
      ),
    onSuccess: (res) => {
      setFeedback(
        res.idempotentReplay
          ? `Idempotent replay prevented duplicate payout (${res.settlement.paymentReference}).`
          : `Settlement paid (${res.settlement.paymentReference}) for ${formatCents(res.settlement.payoutAmountCents)}.`
      );
      void queryClient.invalidateQueries({ queryKey: ["claims"] });
    },
    onError: (err: Error) => setFeedback(`Blocked: ${err.message}`)
  });

  const appealMutation = useMutation({
    mutationFn: (claimId: string) =>
      apiFetch(`/api/v1/claims/${claimId}/appeal`, {
        method: "POST",
        body: JSON.stringify({ reason: appealReason })
      }),
    onSuccess: () => {
      setFeedback("Appeal submitted for senior claim reconsideration.");
      void queryClient.invalidateQueries({ queryKey: ["claims"] });
    },
    onError: (err: Error) => setFeedback(`Error: ${err.message}`)
  });

  const claims = claimsQuery.data?.claims ?? [];
  const activeClaim = claims.find((c) => c.id === selectedClaimId) ?? claims[0];
  const claimEvidence = (claimsQuery.data?.evidence ?? []).filter((e) => e.claimId === activeClaim?.id);
  const claimSettlement = (claimsQuery.data?.settlements ?? []).find((s) => s.claimId === activeClaim?.id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Claims Workflow &amp; Idempotent Settlements</h1>
        <p className="text-sm text-slate-500">
          FNOL submission, policy eligibility validation, document evidence, officer assessment, appeals, and double-payout protection.
        </p>
      </div>

      {feedback && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-medium text-brand-900">
          <AlertCircle className="h-4 w-4 text-brand-600" />
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitClaimMutation.mutate();
          }}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <ClipboardCheck className="h-5 w-5 text-brand-600" />
            <h2 className="text-base font-semibold text-slate-900">Submit New Claim (FNOL)</h2>
          </div>

          <div>
            <label htmlFor="claim-policy" className="block text-xs font-semibold text-slate-600">
              Policy
            </label>
            <select
              id="claim-policy"
              value={policyId}
              onChange={(e) => setPolicyId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {(policiesQuery.data?.policies ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.policyNumber} ({p.status})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="claim-date" className="block text-xs font-semibold text-slate-600">
                Incident Date
              </label>
              <input
                id="claim-date"
                type="date"
                value={incidentDate}
                onChange={(e) => setIncidentDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="claim-amount" className="block text-xs font-semibold text-slate-600">
                Amount ($)
              </label>
              <input
                id="claim-amount"
                type="number"
                min={100}
                value={claimedAmountDollars}
                onChange={(e) => setClaimedAmountDollars(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="claim-category" className="block text-xs font-semibold text-slate-600">
              Incident Category
            </label>
            <input
              id="claim-category"
              value={incidentCategory}
              onChange={(e) => setIncidentCategory(e.target.value)}
              placeholder="collision, windshield, racing..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="claim-desc" className="block text-xs font-semibold text-slate-600">
              Incident Description
            </label>
            <textarea
              id="claim-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitClaimMutation.isPending}
            className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Submit Claim &amp; Check Eligibility
          </button>
        </form>

        <div className="lg:col-span-2 space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-base font-semibold text-slate-900">Claims Queue</h2>
            <div className="space-y-2">
              {claims.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedClaimId(c.id)}
                  className={`w-full text-left rounded-lg border p-3 transition ${
                    activeClaim?.id === c.id
                      ? "border-brand-500 bg-brand-50/50"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {c.claimNumber} • {c.incidentCategory}
                    </span>
                    <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold uppercase text-slate-800">
                      {c.status.replace("_", " ")}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Policy {c.policyNumber} • Claimed {formatCents(c.claimedAmountCents)} •{" "}
                    {c.eligibilityReason}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {activeClaim && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Workflow Actions: {activeClaim.claimNumber}
                  </h3>
                  <p className="text-xs text-slate-500">{activeClaim.description}</p>
                </div>
                <span className="text-sm font-bold text-brand-700">
                  Approved Estimate: {formatCents(activeClaim.approvedAmountCents)}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-lg bg-slate-50 p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-600">
                    <FileUp className="h-4 w-4 text-brand-600" /> Evidence Documents ({claimEvidence.length})
                  </div>
                  {claimEvidence.map((ev) => (
                    <p key={ev.id} className="text-xs text-slate-700">
                      • {ev.fileName} ({Math.round(ev.sizeBytes / 1024)} KB) — Verified
                    </p>
                  ))}
                  <div className="flex gap-2 pt-1">
                    <input
                      aria-label="Evidence file name"
                      value={evidenceFile}
                      onChange={(e) => setEvidenceFile(e.target.value)}
                      className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => uploadEvidenceMutation.mutate(activeClaim.id)}
                      className="rounded bg-slate-800 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-900"
                    >
                      Attach PDF
                    </button>
                  </div>
                </div>

                <div className="rounded-lg bg-slate-50 p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-600">
                    <Scale className="h-4 w-4 text-amber-600" /> Assessment &amp; Settlement
                  </div>
                  <input
                    aria-label="Assessment notes"
                    value={assessNotes}
                    onChange={(e) => setAssessNotes(e.target.value)}
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs"
                  />
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        assessMutation.mutate({
                          claimId: activeClaim.id,
                          decision: "approve",
                          payoutDollars: (activeClaim.approvedAmountCents ?? activeClaim.claimedAmountCents) / 100
                        })
                      }
                      className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        assessMutation.mutate({
                          claimId: activeClaim.id,
                          decision: "reject",
                          payoutDollars: 0
                        })
                      }
                      className="rounded bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => settleMutation.mutate(activeClaim.id)}
                      className="inline-flex items-center gap-1 rounded bg-brand-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-700"
                    >
                      <Banknote className="h-3.5 w-3.5" /> Settle Payout
                    </button>
                    {(activeClaim.status === "rejected" || activeClaim.status === "completeness_failed") && (
                      <button
                        type="button"
                        onClick={() => appealMutation.mutate(activeClaim.id)}
                        className="rounded bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-700"
                      >
                        File Appeal
                      </button>
                    )}
                  </div>
                  {claimSettlement && (
                    <p className="text-xs font-semibold text-emerald-700">
                      Settled Ref: {claimSettlement.paymentReference} ({formatCents(claimSettlement.payoutAmountCents)})
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
