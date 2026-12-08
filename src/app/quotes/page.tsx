"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calculator, CheckCircle2, FilePlus2 } from "lucide-react";
import { apiFetch, formatCents } from "@/lib/apiClient";
import type { Product, Quote } from "@/lib/types";
import { useAuth } from "@/components/Providers";

export default function QuotesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [productId, setProductId] = useState("22222222-2222-4222-8222-222222222201");
  const [coverageAmountDollars, setCoverageAmountDollars] = useState(50000);
  const [deductibleDollars, setDeductibleDollars] = useState(1000);
  const [applicantAge, setApplicantAge] = useState(32);
  const [riskScore, setRiskScore] = useState(20);
  const [priorClaimsCount, setPriorClaimsCount] = useState(0);
  const [ruleVersion, setRuleVersion] = useState<"2026.1" | "2026.2">("2026.2");
  const [feedback, setFeedback] = useState<string | null>(null);

  const productsQuery = useQuery({
    queryKey: ["products"],
    queryFn: () => apiFetch<{ products: Product[] }>("/api/v1/products")
  });

  const quotesQuery = useQuery({
    queryKey: ["quotes", user?.role],
    enabled: !!user,
    queryFn: () => apiFetch<{ quotes: Quote[] }>("/api/v1/quotes")
  });

  const createQuoteMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ quote: Quote }>("/api/v1/quotes", {
        method: "POST",
        body: JSON.stringify({
          productId,
          coverageAmountDollars,
          deductibleDollars,
          applicantAge,
          riskScore,
          priorClaimsCount,
          ruleVersion
        })
      }),
    onSuccess: (res) => {
      setFeedback(
        `Quote ${res.quote.quoteNumber} calculated: ${formatCents(res.quote.annualPremiumCents)}/yr under rule ${res.quote.ruleVersion}.`
      );
      void queryClient.invalidateQueries({ queryKey: ["quotes"] });
    },
    onError: (err: Error) => setFeedback(`Error: ${err.message}`)
  });

  const issuePolicyMutation = useMutation({
    mutationFn: (quoteId: string) =>
      apiFetch<{ policy: { policyNumber: string } }>("/api/v1/policies", {
        method: "POST",
        body: JSON.stringify({
          quoteId,
          effectiveDate: new Date().toISOString().slice(0, 10),
          termMonths: 12
        })
      }),
    onSuccess: (res) => {
      setFeedback(`Issued policy ${res.policy.policyNumber} successfully.`);
      void queryClient.invalidateQueries({ queryKey: ["quotes"] });
      void queryClient.invalidateQueries({ queryKey: ["policies"] });
    },
    onError: (err: Error) => setFeedback(`Error: ${err.message}`)
  });

  const canIssue = user && ["agent", "underwriter", "admin"].includes(user.role);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quotes &amp; Product Catalog</h1>
          <p className="text-sm text-slate-500">
            Versioned Decimal-accurate premium engine with agent &amp; underwriter policy issuance.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-medium text-brand-900"
        >
          <CheckCircle2 className="h-4 w-4 text-brand-600" />
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createQuoteMutation.mutate();
          }}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Calculator className="h-5 w-5 text-brand-600" />
            <h2 className="text-base font-semibold text-slate-900">New Premium Quote</h2>
          </div>

          <div>
            <label htmlFor="quote-product" className="block text-xs font-semibold text-slate-600">
              Insurance Product
            </label>
            <select
              id="quote-product"
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {(productsQuery.data?.products ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.code})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="quote-coverage" className="block text-xs font-semibold text-slate-600">
                Coverage ($)
              </label>
              <input
                id="quote-coverage"
                type="number"
                min={25000}
                step={5000}
                value={coverageAmountDollars}
                onChange={(e) => setCoverageAmountDollars(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="quote-deductible" className="block text-xs font-semibold text-slate-600">
                Deductible ($)
              </label>
              <input
                id="quote-deductible"
                type="number"
                min={0}
                step={250}
                value={deductibleDollars}
                onChange={(e) => setDeductibleDollars(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="quote-age" className="block text-xs font-semibold text-slate-600">
                Age
              </label>
              <input
                id="quote-age"
                type="number"
                min={18}
                max={100}
                value={applicantAge}
                onChange={(e) => setApplicantAge(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="quote-risk" className="block text-xs font-semibold text-slate-600">
                Risk (0-100)
              </label>
              <input
                id="quote-risk"
                type="number"
                min={0}
                max={100}
                value={riskScore}
                onChange={(e) => setRiskScore(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="quote-claims" className="block text-xs font-semibold text-slate-600">
                Prior Claims
              </label>
              <input
                id="quote-claims"
                type="number"
                min={0}
                max={15}
                value={priorClaimsCount}
                onChange={(e) => setPriorClaimsCount(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="quote-rule" className="block text-xs font-semibold text-slate-600">
              Rating Rule Version
            </label>
            <select
              id="quote-rule"
              value={ruleVersion}
              onChange={(e) => setRuleVersion(e.target.value as "2026.1" | "2026.2")}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="2026.2">2026.2 (Current Standard)</option>
              <option value="2026.1">2026.1 (Legacy Baseline)</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={createQuoteMutation.isPending}
            className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {createQuoteMutation.isPending ? "Calculating..." : "Calculate & Save Quote"}
          </button>
        </form>

        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-base font-semibold text-slate-900">Generated Quotes</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-2 pr-3">Quote #</th>
                  <th className="py-2 pr-3">Product</th>
                  <th className="py-2 pr-3">Coverage</th>
                  <th className="py-2 pr-3">Annual</th>
                  <th className="py-2 pr-3">Rule</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(quotesQuery.data?.quotes ?? []).map((q) => (
                  <tr key={q.id}>
                    <td className="py-3 pr-3 font-medium text-slate-900">{q.quoteNumber}</td>
                    <td className="py-3 pr-3 text-slate-600">{q.productCode}</td>
                    <td className="py-3 pr-3 text-slate-600">{formatCents(q.coverageAmountCents)}</td>
                    <td className="py-3 pr-3 font-semibold text-slate-900">
                      {formatCents(q.annualPremiumCents)}
                    </td>
                    <td className="py-3 pr-3 text-xs text-slate-500">v{q.ruleVersion}</td>
                    <td className="py-3 pr-3">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold uppercase text-slate-700">
                        {q.status}
                      </span>
                    </td>
                    <td className="py-3">
                      {q.status === "quoted" && canIssue ? (
                        <button
                          type="button"
                          onClick={() => issuePolicyMutation.mutate(q.id)}
                          disabled={issuePolicyMutation.isPending}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <FilePlus2 className="h-3.5 w-3.5" /> Issue Policy
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">
                          {q.status === "accepted" ? "Converted" : "Agent/UW required"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
