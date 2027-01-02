"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase/client";
import Navbar from "@/components/Navbar";
import { CreditInfo } from "@/types";
import GstInvoiceModal, { InvoiceData } from "@/components/GstInvoiceModal";
import { BillingSkeleton } from "@/components/SkeletonShimmer";

interface Invoice {
  id: string;
  date: string;
  description: string;
  amount: string;
  status: "paid" | "failed";
}

export default function BillingPage() {
  const router = useRouter();
  const [userEmail, setUserEmail] = useState<string>("");
  const [authLoading, setAuthLoading] = useState(true);

  const [activePlan, setActivePlan] = useState("free");
  const [billingCycle, setBillingCycle] = useState("monthly");
  const [credits, setCredits] = useState<CreditInfo | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [roadmapUsed, setRoadmapUsed] = useState(0);
  const [coverLetterUsed, setCoverLetterUsed] = useState(0);
  const [resumeCount, setResumeCount] = useState(0);
  const [isInvoiceOpen, setIsInvoiceOpen] = useState(false);
  const [selectedInvoiceData, setSelectedInvoiceData] = useState<InvoiceData | null>(null);

  useEffect(() => {
    async function loadBillingInfo() {
      try {
        const { data, error } = await supabase.auth.getUser();
        if (error || !data?.user) {
          router.push("/auth/login");
          return;
        }

        const user = data.user;
        if (user.email) setUserEmail(user.email);

        if (typeof window !== "undefined") {
          const monthKey = new Date().toISOString().slice(0, 7);
          setRoadmapUsed(parseInt(localStorage.getItem(`fastHire_roadmaps_count_${user.id}_${monthKey}`) || "0", 10) || 0);
          setCoverLetterUsed(parseInt(localStorage.getItem(`fastHire_coverLetters_count_${user.id}_${monthKey}`) || "0", 10) || 0);
        }

        fetch("/api/resumes", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (Array.isArray(d?.resumes)) setResumeCount(d.resumes.length);
            else if (Array.isArray(d)) setResumeCount(d.length);
          })
          .catch(() => {});

        let currentPlan = "free";
        let loadedCredits: CreditInfo | null = null;
        let detectedCycle = "monthly";

        try {
          const res = await fetch("/api/credits", { cache: "no-store" });
          if (res.ok) {
            const apiCredits = await res.json();
            loadedCredits = apiCredits;
            setCredits(apiCredits);
            currentPlan = apiCredits.planId || "free";
            detectedCycle = apiCredits.billingCycle || "monthly";
            setBillingCycle(detectedCycle);
            if (typeof window !== "undefined") {
              localStorage.setItem(`fastHire_plan_${user.id}`, currentPlan);
              localStorage.setItem(`fastHire_billingCycle_${user.id}`, detectedCycle);
            }
          } else {
            throw new Error("Failed to fetch credits");
          }
        } catch {
          currentPlan = localStorage.getItem(`fastHire_plan_${user.id}`) || "free";
          detectedCycle = localStorage.getItem(`fastHire_billingCycle_${user.id}`) || "monthly";
          setBillingCycle(detectedCycle);
          loadedCredits = {
            freeUsed: 0,
            paidCredits: 2,
            freeRemaining: 2,
            resetAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          };
          setCredits(loadedCredits);
        }

        setActivePlan(currentPlan);

        const invoiceHistory: Invoice[] = [];
        const isPaid = currentPlan === "premium" || currentPlan === "promax" || currentPlan === "team";
        const isYearly = (loadedCredits?.billingCycle || detectedCycle || "monthly").toLowerCase() === "yearly";
        const isProMax = currentPlan === "promax" || currentPlan === "team";

        if (isPaid) {
          const paymentRecord = loadedCredits?.latestPayment;
          const payDate = paymentRecord?.createdAt
            ? new Date(paymentRecord.createdAt).toISOString().split("T")[0]
            : new Date().toISOString().split("T")[0];

          invoiceHistory.push({
            id: paymentRecord?.razorpayPaymentId || `INV-${isProMax ? "PROMAX" : "PRO"}-${isYearly ? "YEARLY" : "MONTHLY"}`,
            date: payDate,
            description: `RoleFuse ${isProMax ? "Pro Max" : "Premium Pro"} ${isYearly ? "Annual" : "Monthly"} Subscription`,
            amount: isProMax ? (isYearly ? "INR 2,507.00" : "INR 209.00") : (isYearly ? "INR 1,247.00" : "INR 104.00"),
            status: "paid",
          });
        }

        setInvoices(invoiceHistory);
        setAuthLoading(false);
      } catch {
        router.push("/auth/login");
      }
    }

    loadBillingInfo();
  }, [router]);

  const handlePrintReceipt = (invoice: Invoice) => {
    const isProMax = activePlan === "promax" || activePlan === "team" || invoice.description.includes("Pro Max");
    const isYear = billingCycle === "yearly" || invoice.description.toLowerCase().includes("annual");
    const base = isProMax ? (isYear ? 2388 : 199) : (isYear ? 1188 : 99);
    const gst = isProMax ? (isYear ? 119 : 10) : (isYear ? 59 : 5);
    const total = isProMax ? (isYear ? 2507 : 209) : (isYear ? 1247 : 104);

    setSelectedInvoiceData({
      invoiceNumber: invoice.id.toUpperCase(),
      date: invoice.date,
      userName: "RoleFuse Subscriber",
      userEmail: userEmail || "subscriber@rolefuse.in",
      planName: isProMax
        ? isYear
          ? "RoleFuse Pro Max Annual Plan"
          : "RoleFuse Pro Max Monthly Plan"
        : isYear
          ? "RoleFuse Premium Pro Annual Plan"
          : "RoleFuse Premium Pro Monthly Plan",
      billingCycle: (isYear ? "yearly" : "monthly") as any,
      basePrice: base,
      gstAmount: gst,
      totalAmount: total,
      paymentId: invoice.id.startsWith("pay_") ? invoice.id : `rzp_live_${invoice.id.toLowerCase().replace(/[^a-z0-9]/g, "")}`,
    });
    setIsInvoiceOpen(true);
  };

  if (authLoading) {
    return <BillingSkeleton />;
  }

  const isOwner = Boolean(credits?.isOwner);
  const isProMax = activePlan === "promax" || activePlan === "team";
  const isPremium = activePlan === "premium";

  const optLimit = isOwner ? null : isProMax ? 60 : isPremium ? 20 : 2;
  const roadmapLimit = isOwner ? null : isProMax ? 15 : isPremium ? 5 : null;
  const coverLetterLimit = isOwner ? null : isProMax ? 15 : isPremium ? 5 : 1;
  const resumeLimit = isOwner ? null : isProMax ? 40 : isPremium ? 20 : null;

  const remaining =
    isOwner
      ? null
      : typeof credits?.freeRemaining === "number"
        ? credits.freeRemaining
        : Math.max(0, (optLimit ?? 2) - (credits?.freeUsed ?? 0));

  const optUsed = isOwner
    ? credits?.freeUsed ?? 0
    : Math.max(0, (optLimit ?? 2) - (remaining ?? 0));

  const planBadge = isOwner ? "OWNER" : isProMax ? "PRO MAX" : isPremium ? "PRO" : "FREE";
  const planName = isOwner
    ? "Owner plan"
    : isProMax
      ? "Pro Max plan"
      : isPremium
        ? "Premium Pro plan"
        : "Free plan";

  type UsageRow = { label: string; used?: number; limit?: number | null; text?: string };
  const usageRows: UsageRow[] = isOwner
    ? [
        { label: "Optimizations", used: optUsed, limit: null, text: `${optUsed} used · Unlimited` },
        { label: "Skill roadmaps", used: roadmapUsed, limit: null, text: `${roadmapUsed} used · Unlimited` },
        { label: "Cover letters", used: coverLetterUsed, limit: null, text: `${coverLetterUsed} used · Unlimited` },
        { label: "Saved resumes", used: resumeCount, limit: null, text: `${resumeCount} saved · Unlimited` },
        { label: "PDF & DOCX downloads", text: "Unlimited" },
        { label: "LinkedIn Profile Optimizer", text: "Included" },
        { label: "AI Mock Interview Coach", text: "Included" },
        { label: "Scan history retention", text: "Unlimited" },
      ]
    : isProMax
      ? [
          { label: "Optimizations", used: optUsed, limit: optLimit },
          { label: "Skill roadmaps", used: roadmapUsed, limit: roadmapLimit },
          { label: "Cover letters", used: coverLetterUsed, limit: coverLetterLimit },
          { label: "Saved resumes", used: resumeCount, limit: resumeLimit },
          { label: "PDF & DOCX downloads", text: "Unlimited" },
          { label: "LinkedIn Profile Optimizer", text: "Included" },
          { label: "AI Mock Interview Coach", text: "Included" },
          { label: "Scan history retention", text: "4 months" },
        ]
      : isPremium
        ? [
            { label: "Optimizations", used: optUsed, limit: optLimit },
            { label: "Skill roadmaps", used: roadmapUsed, limit: roadmapLimit },
            { label: "Cover letters", used: coverLetterUsed, limit: coverLetterLimit },
            { label: "Saved resumes", used: resumeCount, limit: resumeLimit },
            { label: "PDF & DOCX downloads", text: "Unlimited" },
            { label: "Scan history retention", text: "2 months" },
          ]
        : [
            { label: "Optimizations", used: optUsed, limit: optLimit },
            { label: "Cover letters", used: coverLetterUsed, limit: coverLetterLimit },
            { label: "Resume downloads", text: "1 sample (PDF + DOCX)" },
            { label: "Cover letter downloads", text: "1 sample (PDF + DOCX)" },
          ];

  return (
    <div className="flex flex-col min-h-screen bg-transparent text-slate-900 font-sans">
      <Navbar />

      <main className="flex-1 mx-auto max-w-3xl w-full px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        {/* Title */}
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Billing &amp; usage
          </h1>
          <p className="text-sm text-slate-500">
            Your plan, what you&apos;ve used this month, and every payment.
          </p>
        </div>

        {/* Plan Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-[#087F6E]">Active</div>
            <div className="text-lg font-semibold text-slate-900">{planName}</div>
            {credits?.expiresAt && (
              <div className="text-xs text-slate-500 tabular-nums">
                Expires {new Date(credits.expiresAt).toLocaleDateString()}
              </div>
            )}
          </div>
          <Link
            href="/dashboard/pricing"
            className="inline-flex items-center justify-center h-9 px-4 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors shrink-0"
          >
            {isOwner || isProMax ? "Manage plan" : "Upgrade your plan"}
          </Link>
        </div>

        {/* This Month's Usage */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">This month&apos;s usage</h2>
            <span className="text-[11px] font-semibold tracking-wider uppercase text-slate-500">
              {planBadge}
            </span>
          </div>

          <div className="space-y-4">
            {usageRows.map((row) => {
              const hasMeter = typeof row.used === "number" && typeof row.limit === "number";
              const limitReached = hasMeter && (row.used as number) >= (row.limit as number);
              const pct = hasMeter
                ? Math.min(100, Math.round(((row.used as number) / Math.max(row.limit as number, 1)) * 100))
                : 0;
              return (
                <div key={row.label} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium text-slate-800">{row.label}</span>
                    <span className={`text-xs tabular-nums ${limitReached ? "text-rose-600 font-medium" : "text-slate-600"}`}>
                      {row.text
                        ? row.text
                        : `${row.used} of ${row.limit}${limitReached ? " — limit reached" : ""}`}
                    </span>
                  </div>
                  {hasMeter && (
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          limitReached ? "bg-rose-500" : "bg-[#087F6E]"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
            {activePlan === "free"
              ? "Your free allowance is one-time and does not refill. Paid plans reset with your billing cycle."
              : "Paid plans reset automatically with your billing cycle."}
          </p>
        </div>

        {/* Payments */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          {invoices.length === 0 ? (
            <p className="text-sm text-slate-600">
              No payments yet &mdash; you&apos;re on the free plan.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {invoices.map((inv) => (
                <div
                  key={inv.id}
                  onClick={() => handlePrintReceipt(inv)}
                  className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">{inv.description}</div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {inv.date} &middot; {inv.status.toUpperCase()}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-sm font-semibold text-slate-900 tabular-nums">{inv.amount}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePrintReceipt(inv);
                      }}
                      className="h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      Invoice
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Help */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-900">Need help?</h2>
            <p className="text-xs text-slate-500">
              Payment issues, plan questions, anything else &mdash; we reply within 24 hours.
            </p>
          </div>
          <a
            href="mailto:support@rolefuse.in?subject=RoleFuse%20Billing%20Support"
            className="inline-flex items-center justify-center h-9 px-4 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 transition-colors shrink-0"
          >
            Email support
          </a>
        </div>
      </main>

      {selectedInvoiceData && (
        <GstInvoiceModal
          isOpen={isInvoiceOpen}
          onClose={() => setIsInvoiceOpen(false)}
          invoice={selectedInvoiceData}
        />
      )}
    </div>
  );
}
