"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BookOpen,
  Calculator,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  Shield,
  ShieldCheck
} from "lucide-react";
import type { UserRole } from "@/lib/types";
import { useAuth } from "./Providers";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/quotes", label: "Quotes & Products", icon: Calculator },
  { href: "/policies", label: "Policies & Renewals", icon: FileText },
  { href: "/claims", label: "Claims & Payouts", icon: ClipboardCheck },
  { href: "/analytics", label: "Risk Analytics", icon: Activity },
  { href: "/audit", label: "Audit & Security", icon: ShieldCheck },
  { href: "/docs", label: "API Docs", icon: BookOpen }
];

const ROLE_LABELS: Array<{ value: UserRole; label: string; hint: string }> = [
  { value: "admin", label: "Administrator (Sara Vance)", hint: "Full platform & audit" },
  { value: "policyholder", label: "Policyholder (Alex Rivera)", hint: "Own quotes, policies, claims" },
  { value: "agent", label: "Insurance Agent (Maya Chen)", hint: "Quotes, issue, endorsements" },
  { value: "underwriter", label: "Underwriter (Liam Patel)", hint: "Approvals & risk analytics" },
  { value: "claims_officer", label: "Claims Officer (Nora Brooks)", hint: "Evidence & assessments" },
  { value: "finance_officer", label: "Finance Officer (Ethan Ross)", hint: "Idempotent settlements" }
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, loading, switchRole } = useAuth();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold tracking-tight text-slate-900">InsureCore</span>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200">
                  Sandbox & Rule v2026.2
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Policy, Underwriting &amp; Claims Management Platform
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label htmlFor="role-switcher" className="text-xs font-medium text-slate-500">
              Active Role
            </label>
            <select
              id="role-switcher"
              aria-label="Switch active user role"
              disabled={loading}
              value={user?.role ?? "admin"}
              onChange={(e) => void switchRole(e.target.value as UserRole)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 shadow-sm focus:border-brand-500 focus:outline-none"
            >
              {ROLE_LABELS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <nav
          aria-label="Primary Navigation"
          className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 pb-2 sm:px-6"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  active
                    ? "bg-brand-50 text-brand-700 ring-1 ring-brand-200"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">{children}</main>

      <footer className="border-t border-slate-200 bg-white py-4 text-xs text-slate-500">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6">
          <span>
            InsureCore Educational Engineering Platform • Synthetic Non-Production Data Only
          </span>
          <span>
            Signed in as{" "}
            <strong className="text-slate-700">
              {user ? `${user.fullName} (${user.role})` : "Initializing..."}
            </strong>
          </span>
        </div>
      </footer>
    </div>
  );
}
