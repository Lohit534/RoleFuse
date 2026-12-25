"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Check,
  CheckCircle2,
  X,
  ArrowRight,
  Sparkles,
  Loader2,
  CreditCard,
  Lock,
  ShieldCheck,
  Plus,
  Minus,
  HelpCircle,
  AlertTriangle,
  Receipt,
  Download
} from "lucide-react";
import SiteMessageBanner from "@/components/SiteMessageBanner";
import { showSiteMessage } from "@/store/useSiteMessageStore";
import ScrollFadeIn from "@/components/ScrollFadeIn";
import GstInvoiceModal, { InvoiceData } from "@/components/GstInvoiceModal";
import { PricingSkeleton } from "@/components/SkeletonShimmer";
import { useOffer } from "@/components/useOffer";
import { formatCompactCountdown, formatCountdownParts } from "@/lib/offer";
import OfferCountdown from "@/components/OfferCountdown";
import WinterEffectsLayer from "@/components/WinterEffectsLayer";

interface Plan {
  id: "free" | "premium" | "promax";
  name: string;
  priceMonthly: string;
  priceYearly: string;
  periodMonthly: string;
  periodYearly: string;
  annualCharged?: string;
  description: string;
  features: string[];
  cta: string;
  popular?: boolean;
}

const PLANS: Plan[] = [
  {
    id: "free",
    name: "Free Career Tier",
    priceMonthly: "₹0",
    priceYearly: "₹0",
    periodMonthly: "forever",
    periodYearly: "forever",
    description: "Perfect for casual job seekers needing basic optimization.",
    features: [
      "2 AI resume optimizations per month",
      "Cover Letter Studio (1 sample letter)",
      "1 resume download (PDF + DOCX)",
      "1 cover letter download (PDF + DOCX)",
      "Job application tracker"
    ],
    cta: "Current Plan"
  },
  {
    id: "premium",
    name: "Premium Pro",
    priceMonthly: "₹104",
    priceYearly: "₹312",
    periodMonthly: "month",
    periodYearly: "4 months",
    annualCharged: "₹78/mo (3 mo + 1 mo free)",
    description: "For active job hunters targeting multiple roles.",
    features: [
      "20 AI resume optimizations per month",
      "Unlimited PDF + DOCX downloads",
      "Cover Letter AI Studio (5 / month)",
      "Skills learning roadmap (5/month)",
      "Build up to 20 resumes from scratch",
      "AI resume builder (improve bullets, write summary)",
      "Import resume via AI",
      "Optimization history logs (2 months retention)",
      "Job application tracker",
      "Priority support"
    ],
    cta: "Upgrade to Pro",
    popular: true
  },
  {
    id: "promax",
    name: "Pro Max",
    priceMonthly: "₹209",
    priceYearly: "₹627",
    periodMonthly: "month",
    periodYearly: "4 months",
    annualCharged: "₹157/mo (3 mo + 1 mo free)",
    description: "For active career changers needing maximum optimization power, LinkedIn optimization, and AI cover letters.",
    features: [
      "60 AI resume optimizations per month",
      "Unlimited PDF + DOCX downloads",
      "Skills learning roadmap (15/month)",
      "Build up to 40 resumes from scratch",
      "Cover Letter AI Studio (15 / month)",
      "LinkedIn Profile Optimizer",
      "AI Mock Interview Coach",
      "AI resume builder (improve bullets, write summary)",
      "Import resume via AI",
      "Optimization history logs (4 months retention)",
      "Job application tracker",
      "Priority support"
    ],
    cta: "Upgrade to Pro Max"
  }
];

interface FAQItem {
  question: string;
  answer: string;
}

const FAQ_ITEMS: FAQItem[] = [
  {
    question: "Can I see my results before paying?",
    answer: "Yes! You can input your resume and job description, run the optimization, and view your ATS scores and optimized suggestions before making any payments."
  },
  {
    question: "Are payments or plan switches refundable?",
    answer: "No. All payments, plan upgrades, and plan switches are strictly non-refundable. Whenever you purchase or switch a plan, money is non-refundable under any circumstances."
  },
  {
    question: "What is Premium Pro?",
    answer: "Premium Pro is our signature individual package designed for active job hunters, providing 20 monthly AI optimizations, full PDF/DOCX downloads, and custom instruction tuning."
  },
  {
    question: "What counts as a \"skill roadmap\"?",
    answer: "A skill roadmap is an AI-generated step-by-step learning guide that identifies gaps between your resume and a target job, recommending courses, topics, and projects."
  },
  {
    question: "What is the Optimization History?",
    answer: "It is a history log of all your previous resume scans and optimizations, stored for up to 4 months to let you retrieve and download previous versions."
  },
  {
    question: "Can I edit my resume or cover letter after the AI generates it?",
    answer: "Absolutely! Our interactive builder lets you refine personal information, experiences, and project descriptions manually inside the preview screen."
  },
  {
    question: "What is the difference between monthly and yearly plans?",
    answer: "Monthly plans bill every 30 days. Yearly plans are billed annually and offer heavily discounted pricing equivalent to 2 months free extra."
  },
  {
    question: "Can I cancel or switch my subscription?",
    answer: "Yes, anytime. Your plan stays active until the end of your billing cycle. Please note: all payments and plan switches are strictly non-refundable."
  },
  {
    question: "Is Razorpay secure?",
    answer: "Yes. Razorpay is PCI-DSS compliant. We never store your card details."
  },
];

export default function PricingPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string>("");
  const [authLoading, setAuthLoading] = useState(true);
  const [currentPlan, setCurrentPlan] = useState<string | null>(null);
  const [billingCycle, setBillingCycle] = useState<"monthly" | "quarterly">("monthly");
  const [isOwner, setIsOwner] = useState(false);
  const [isFirst50, setIsFirst50] = useState(false);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);

  // GST Invoice Modal State
  const [isInvoiceOpen, setIsInvoiceOpen] = useState(false);
  const [invoiceData, setInvoiceData] = useState<InvoiceData | null>(null);
  const [showDowngradeModal, setShowDowngradeModal] = useState(false);

  // Checkout Modal State
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);

  // Payment Success Details Modal State
  const [successDetails, setSuccessDetails] = useState<{
    planName: string;
    planId: string;
    amount: number;
    cycle: string;
    paymentId: string;
  } | null>(null);

  // FAQ open/close index state — first one open by default
  const [openFAQIndex, setOpenFAQIndex] = useState<number | null>(0);
  const [winterClaimedOpen, setWinterClaimedOpen] = useState(false);
  const [winterClaimLoading, setWinterClaimLoading] = useState(false);
  const [winterClaimed, setWinterClaimed] = useState(false);

  const handleWinterClaimClick = async () => {
    let activeUid = userId;
    if (!activeUid) {
      try {
        const { data } = await supabase.auth.getSession();
        activeUid = data?.session?.user?.id || null;
      } catch {}
    }
    if (!activeUid) {
      router.push("/auth/login?redirect=/dashboard/pricing");
      return;
    }
    if (winterClaimLoading || winterClaimed) return;
    setWinterClaimLoading(true);
    // Record offer claim for Admin Portal visibility (non-blocking)
    fetch("/api/offer/claim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ offerId: offer.id }),
    }).catch(() => {});
    setTimeout(() => {
      setWinterClaimLoading(false);
      setWinterClaimed(true);
      try {
        localStorage.setItem(`rolefuse_offer_claimed_${offer.id}_${activeUid}`, "true");
      } catch {}
      setWinterClaimedOpen(true);
    }, 2000);
  };

  // Festive Offer state (client-only after mount, auto-updates every 1s)
  const { mounted: offerMounted, status: offerStatus, msLeft: offerMsLeft, offer } = useOffer();
  const isOfferActive = offerMounted && offerStatus === "active";

  // Sync billingCycle with ?billing=quarterly in URL
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("billing") === "quarterly" || params.get("billing") === "3months") {
      setBillingCycle("quarterly");
    }
  }, []);

  // Load Razorpay Script dynamically
  useEffect(() => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    document.body.appendChild(script);
    return () => {
      try {
        document.body.removeChild(script);
      } catch (e) { }
    };
  }, []);

  // Initialize and load plan state (fast session check + credits fetch with PricingSkeleton shimmer)
  useEffect(() => {
    async function checkUser() {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        let activeUser = sessionData?.session?.user ?? null;
        if (!activeUser) {
          const { data, error } = await supabase.auth.getUser();
          if (error || !data?.user) {
            setUserId(null);
            setCurrentPlan(null);
            setAuthLoading(false);
            return;
          }
          activeUser = data.user;
        }
        setUserId(activeUser.id);
        if (activeUser.email) setUserEmail(activeUser.email);

        // Check if this user already claimed the Winter Sale offer
        try {
          if (localStorage.getItem(`rolefuse_offer_claimed_${offer.id}_${activeUser.id}`) === "true") {
            setWinterClaimed(true);
          }
        } catch {}
        fetch(`/api/offer/claim?offerId=${encodeURIComponent(offer.id)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data?.claimed) {
              setWinterClaimed(true);
              try {
                localStorage.setItem(`rolefuse_offer_claimed_${offer.id}_${activeUser.id}`, "true");
              } catch {}
            }
          })
          .catch(() => {});

        // Pre-load cached plan immediately and show plans without waiting for /api/credits roundtrip
        const cachedPlan = localStorage.getItem(`fastHire_plan_${activeUser.id}`);
        if (cachedPlan) {
          setCurrentPlan(cachedPlan);
        } else {
          setCurrentPlan("free");
        }
        setAuthLoading(false);

        try {
          const res = await fetch("/api/credits");
          if (res.ok) {
            const apiCredits = await res.json();
            if (apiCredits.isOwner) setIsOwner(true);
            if (apiCredits.paidCredits >= 365 || apiCredits.isFirst50) setIsFirst50(true);
            if (apiCredits.expiresAt) setExpiresAt(apiCredits.expiresAt);
            
            let plan = "free";
            if (apiCredits.isOwner) {
              plan = apiCredits.planId || "premium";
            } else if (apiCredits.planId === "promax" && !apiCredits.isFirst50) {
              plan = "promax";
            } else if (apiCredits.planId === "premium" || apiCredits.isFirst50 || apiCredits.paidCredits > 0) {
              plan = "premium";
            } else {
              plan = apiCredits.planId || cachedPlan || "free";
            }
            
            localStorage.setItem(`fastHire_plan_${activeUser.id}`, plan);
            setCurrentPlan(plan);
          }
        } catch (e) {
          // Keep cached plan displayed if background refresh fails
        }
      } catch (err) {
        setAuthLoading(false);
      }
    }
    checkUser();
  }, [router]);

  const handlePlanAction = async (plan: Plan) => {
    if (!userId) {
      if (plan.id === "free") {
        router.push("/auth/signup");
      } else {
        router.push("/auth/login?redirect=/dashboard/pricing");
      }
      return;
    }
    if (isOwner) {
      if (plan.id === currentPlan) {
        return; // already on this plan
      }
      try {
        if (userId) {
          const res = await fetch("/api/credits", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ planId: plan.id })
          });

          if (!res.ok) {
            throw new Error("Failed to sync plan state on backend");
          }

          localStorage.setItem(`fastHire_plan_${userId}`, plan.id);
          setCurrentPlan(plan.id);

          const limitValue = plan.id === "premium" ? 20 : plan.id === "promax" ? 60 : 2;
          const creditsObject = {
            freeUsed: 0,
            paidCredits: limitValue,
            freeRemaining: limitValue,
            resetAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
          };
          localStorage.setItem(`fastHire_mockCredits_${userId}`, JSON.stringify(creditsObject));

          showSiteMessage("success", `Switched simulated plan to ${plan.name} (Owner Account Bypass).`);
        }
      } catch (err: any) {
        showSiteMessage("error", "Failed to switch plan: " + err.message);
      }
      return;
    }

    if (plan.id === currentPlan) {
      return; // already on this plan
    }

    if (plan.id === "free") {
      setShowDowngradeModal(true);
      return;
    }

    // Trigger billing modal
    setSelectedPlan(plan);
    setIsCheckoutOpen(true);
  };

  const executeDowngradeToFree = async () => {
    try {
      if (userId) {
        const res = await fetch("/api/credits", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ planId: "free" })
        });

        if (!res.ok) {
          throw new Error("API request failed");
        }

        localStorage.setItem(`fastHire_plan_${userId}`, "free");
        setCurrentPlan("free");
      }
    } catch (err) {
      showSiteMessage("error", "Failed to downgrade plan. Please try again.");
    } finally {
      setShowDowngradeModal(false);
    }
  };

  // Checkout submission handler
  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan || !userId) return;

    setCheckoutLoading(true);

    const priceNum = billingCycle === "monthly"
      ? (selectedPlan.id === "premium" ? 99 : 199)
      : (selectedPlan.id === "premium" ? 1188 : 2388);

    let userEmail = "";
    let userName = "";
    try {
      const { data } = await supabase.auth.getUser();
      userEmail = data?.user?.email || "";
      userName = data?.user?.user_metadata?.full_name || data?.user?.user_metadata?.name || "";
    } catch (err) { }

    // Check if Razorpay script is loaded in window
    if (typeof (window as any).Razorpay !== "undefined") {
      try {
        // 1. Create order server-side
        const orderRes = await fetch("/api/payment/create-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ planId: selectedPlan.id, billingCycle }),
        });

        if (!orderRes.ok) {
          const err = await orderRes.json().catch(() => ({}));
          throw new Error(err.error || "Failed to create payment order.");
        }

        const { orderId, amount, currency, keyId } = await orderRes.json();

        // 2. Open Razorpay checkout with real order ID
        const options = {
          key: keyId,
          amount,
          currency,
          order_id: orderId,
          name: "RoleFuse",
          description: `${selectedPlan.name} (${billingCycle})`,
          image: "https://qasfeyddyolpdvmiogkl.supabase.co/storage/v1/object/public/assets/logo.png",
          handler: async function (response: any) {
            try {
              // 3. Verify payment server-side (HMAC signature check)
              const verifyRes = await fetch("/api/payment/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                  planId: selectedPlan.id,
                  billingCycle,
                }),
              });

              if (!verifyRes.ok) {
                const errData = await verifyRes.json().catch(() => ({}));
                throw new Error(errData.error || "Payment verification failed.");
              }

              const verifyData = await verifyRes.json().catch(() => ({}));

              // 4. Update local state & broadcast live credits update
              localStorage.setItem(`fastHire_plan_${userId}`, selectedPlan.id);
              localStorage.setItem(`fastHire_billingCycle_${userId}`, billingCycle);
              localStorage.setItem(`fastHire_planDate_${userId}`, new Date().toISOString());
              setCurrentPlan(selectedPlan.id);

              const limitValue = typeof verifyData.paidCredits === "number"
                ? verifyData.paidCredits
                : selectedPlan.id === "premium" ? 20 : 90;
              if (typeof window !== "undefined") {
                window.dispatchEvent(
                  new CustomEvent("credits-updated", { detail: { creditsRemaining: limitValue } })
                );
              }
              showSiteMessage(
                "success",
                `Payment successful! ${selectedPlan.name} activated with ${limitValue} credits.`
              );

              setIsCheckoutOpen(false);

              // Set rich success confirmation details
              const calculatedAmount = selectedPlan.id === "premium" ? (billingCycle === "monthly" ? 104 : 312) : (billingCycle === "monthly" ? 209 : 627);
              setSuccessDetails({
                planName: selectedPlan.name,
                planId: selectedPlan.id,
                amount: calculatedAmount,
                cycle: billingCycle === "monthly" ? "30 Days Access (Monthly)" : "120 Days Access (3 Months + 1 Month Free)",
                paymentId: response.razorpay_payment_id || "pay_verified",
              });
            } catch (err: any) {
              showSiteMessage("error", err.message || "Payment processed but verification failed. Contact support.");
            } finally {
              setCheckoutLoading(false);
            }
          },
          prefill: { email: userEmail },
          theme: { color: "#087F6E" },
          modal: {
            ondismiss: function () {
              setCheckoutLoading(false);
              // Trigger automated abandoned checkout recovery email
              if (userEmail) {
                fetch("/api/payment/abandoned", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    planId: selectedPlan.id,
                    billingCycle,
                    price: billingCycle === "quarterly" ? `${selectedPlan.priceYearly}/4mo` : `${selectedPlan.priceMonthly}/mo`,
                    email: userEmail,
                    name: userName,
                  }),
                }).catch(() => {});
              }
            }
          }
        };

        const rzp = new (window as any).Razorpay(options);
        rzp.open();
      } catch (err: any) {
        showSiteMessage("error", err.message || "Failed to initialize payment.");
        setCheckoutLoading(false);
      }
    } else {
      // Sandbox fallback simulated Razorpay checkout window
      setTimeout(async () => {
        try {
          const res = await fetch("/api/credits", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ planId: selectedPlan.id })
          });

          if (!res.ok) {
            throw new Error("Failed to update credits");
          }

          localStorage.setItem(`fastHire_plan_${userId}`, selectedPlan.id);
          localStorage.setItem(`fastHire_billingCycle_${userId}`, billingCycle);
          localStorage.setItem(`fastHire_planDate_${userId}`, new Date().toISOString());
          setCurrentPlan(selectedPlan.id);

          const limitValue = selectedPlan.id === "premium" ? 20 : selectedPlan.id === "promax" ? 60 : 2;
          const creditsObject = {
            freeUsed: 0,
            paidCredits: limitValue,
            freeRemaining: limitValue,
            resetAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
          };
          localStorage.setItem(`fastHire_mockCredits_${userId}`, JSON.stringify(creditsObject));

          setIsCheckoutOpen(false);

          const calculatedAmount = selectedPlan.id === "premium" ? (billingCycle === "monthly" ? 104 : 312) : (billingCycle === "monthly" ? 209 : 627);
          setSuccessDetails({
            planName: selectedPlan.name,
            planId: selectedPlan.id,
            amount: calculatedAmount,
            cycle: billingCycle === "monthly" ? "30 Days Access (Monthly)" : "120 Days Access (3 Months + 1 Month Free)",
            paymentId: "pay_simulated_" + Date.now().toString().slice(-8),
          });
        } catch (err: any) {
          showSiteMessage("error", "Failed to update credits in sandbox.");
        } finally {
          setCheckoutLoading(false);
        }
      }, 1500);
    }
  };

  const toggleFAQ = (idx: number) => {
    setOpenFAQIndex(openFAQIndex === idx ? null : idx);
  };

  const handleBillingCycleChange = (cycle: "monthly" | "quarterly") => {
    setBillingCycle(cycle);
    if (userId) {
      localStorage.setItem(`fastHire_billingCycle_${userId}`, cycle);
    }
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (cycle === "quarterly") {
        url.searchParams.set("billing", "quarterly");
      } else {
        url.searchParams.delete("billing");
      }
      window.history.replaceState({}, "", url.toString());
    }
  };

  const parsePlanAmount = (raw: string): number => {
    const num = Number(String(raw || "0").replace(/[^0-9.]/g, ""));
    return Number.isFinite(num) ? num : 0;
  };

  const formatINR = (amount: number): string =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(amount);

  const paidPlans = PLANS.filter((p) => p.id !== "free");
  const hasPaidPlans = paidPlans.length > 0;
  const maxYearlySavePercent = paidPlans.reduce((best, p) => {
    const m = parsePlanAmount(p.priceMonthly);
    const y = parsePlanAmount(p.priceYearly);
    if (m > 0 && y > 0 && y < m * 12) {
      return Math.max(best, Math.round((1 - y / (m * 12)) * 100));
    }
    return best;
  }, 0);

  if (authLoading) {
    return <PricingSkeleton />;
  }

  return (
    <div className="flex flex-col min-h-screen bg-transparent text-[#111827] font-sans select-text">
      <Navbar />

      <main className="flex-1 mx-auto max-w-7xl w-full px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 pb-28 sm:pb-10 flex flex-col gap-10">
        {!userId && <SiteMessageBanner />}

        {/* Title details */}
        <ScrollFadeIn className="text-center space-y-4">
          <h1 className="text-3xl sm:text-4xl font-semibold text-slate-900 tracking-[-0.02em] leading-[1.15]">
            Choose the plan that <span className="text-teal-600">fits your goals</span>
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto font-normal leading-relaxed">
            Get access to powerful AI tools and take control of your career journey.
          </p>

          {offerMounted && (offerStatus === "active" || offerStatus === "upcoming") && (() => {
            const parts = formatCountdownParts(offerMsLeft);
            return (
              <div className="relative max-w-4xl mx-auto w-full text-left pt-2">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-x-4 sm:-inset-x-10 -inset-y-4 sm:-inset-y-6 rounded-3xl blur-3xl opacity-80"
                  style={{
                    background:
                      "radial-gradient(ellipse at 50% 45%, rgba(56, 189, 248, 0.42) 0%, rgba(59, 130, 246, 0.24) 45%, transparent 75%)",
                  }}
                />
                <div className="relative z-10 rounded-2xl overflow-hidden bg-gradient-to-r from-[#060913] via-[#0b1f3a] to-[#134e6f] border border-sky-400/25 p-4 sm:p-7 text-white shadow-[0_12px_45px_-8px_rgba(56,189,248,0.45)] flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 md:gap-6">
                  <WinterEffectsLayer variant="dark" />
                  {/* Left Copy */}
                  <div className="relative z-10 space-y-2 text-center md:text-left">
                    <div className="text-base sm:text-2xl font-black uppercase tracking-tight text-[#d9f99d] leading-snug">
                      WINTER SALE — 1 MONTH PRO MAX FREE
                    </div>
                    <div className="text-xs sm:text-lg font-extrabold uppercase tracking-wide text-white leading-snug">
                      CHRISTMAS TO NEW YEAR • DEC 25 – JAN 1
                    </div>
                    <p className="text-xs sm:text-sm text-slate-300 font-normal">
                      {offerStatus === "active"
                        ? "Authorized users can log in between Dec 25 & Jan 1 to claim 1 Month of Pro Max free."
                        : "Winter sale starts on Dec 25. Authorized users can claim 1 Month Pro Max free from Dec 25 – Jan 1."}
                    </p>
                    <div className="pt-1 flex justify-center md:justify-start">
                      {offerStatus === "active" ? (
                        winterClaimed ? (
                          <button
                            type="button"
                            disabled
                            className="inline-flex items-center justify-center gap-1.5 px-5 py-2 sm:py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-300/40 text-emerald-200 text-xs font-bold cursor-not-allowed min-w-[110px]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Claimed</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={winterClaimLoading}
                            onClick={handleWinterClaimClick}
                            className="inline-flex items-center justify-center gap-1.5 px-5 py-2 sm:py-1.5 rounded-lg bg-[#d9f99d] hover:bg-[#bef264] disabled:opacity-80 disabled:cursor-wait text-slate-950 text-xs font-bold transition-colors cursor-pointer shadow-sm min-w-[110px]"
                          >
                            {winterClaimLoading ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                <span>Claiming...</span>
                              </>
                            ) : (
                              <span>{userId ? "Claim" : "Sign in to Claim"}</span>
                            )}
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          disabled
                          title="Claim opens on December 25"
                          className="inline-flex items-center justify-center px-4 py-1.5 rounded-lg bg-white/10 text-slate-300 text-xs font-semibold cursor-not-allowed border border-white/15"
                        >
                          Claim (Starts Dec 25)
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Right Countdown Tiles */}
                  <div className="relative z-10 rounded-xl bg-white/5 backdrop-blur-xs border border-white/15 p-2.5 sm:p-4 shrink-0 w-full md:w-auto">
                    <div className="text-[11px] text-slate-300 text-center font-medium mb-2">
                      {offerStatus === "active" ? "Winter sale ends in..." : "Winter sale starts in..."}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                      {[
                        { label: "Days", value: parts.days },
                        { label: "Hours", value: parts.hours },
                        { label: "Minutes", value: parts.minutes },
                        { label: "Seconds", value: parts.seconds },
                      ].map((t) => (
                        <div
                          key={t.label}
                          className="bg-white/10 border border-white/10 rounded-lg px-1.5 sm:px-2.5 py-2 text-center min-w-0 sm:min-w-[54px]"
                        >
                          <div className="text-base sm:text-xl font-extrabold tabular-nums text-white leading-none">
                            {t.value}
                          </div>
                          <div className="text-[9px] sm:text-[10px] text-slate-300 mt-1 font-medium truncate">
                            {t.label}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Current Plan & Billing Button Bar */}
          {userId && (
            <div className="max-w-3xl mx-auto w-full rounded-2xl border border-slate-200 bg-white px-5 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 text-left">
              <div className="text-xs sm:text-sm text-slate-600">
                You&apos;re currently on{" "}
                <span className="font-semibold text-slate-900">
                  {isOwner
                    ? "Owner Unlimited"
                    : currentPlan === "promax"
                    ? "Pro Max"
                    : currentPlan === "premium"
                    ? "Premium Pro"
                    : "Free Career Tier"}
                </span>
              </div>
              <Link
                href="/dashboard/billing"
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 shrink-0"
              >
                <CreditCard className="h-3.5 w-3.5 text-slate-600" />
                <span>Billing</span>
              </Link>
            </div>
          )}

          {/* Monthly / Yearly Toggle switch (shown only if at least one paid plan exists) */}
          {hasPaidPlans && (
            <div className="flex justify-center pt-2 select-none">
              <div
                role="group"
                aria-label="Billing cycle"
                className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200"
              >
                <button
                  type="button"
                  aria-pressed={billingCycle === "monthly"}
                  onClick={() => handleBillingCycleChange("monthly")}
                  className={`text-xs font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                    billingCycle === "monthly"
                      ? "bg-white text-slate-900 border border-slate-200"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  aria-pressed={billingCycle === "quarterly"}
                  onClick={() => handleBillingCycleChange("quarterly")}
                  className={`text-xs font-semibold px-4 py-2 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                    billingCycle === "quarterly"
                      ? "bg-white text-slate-900 border border-slate-200"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span>3 Months</span>
                  <Badge className="bg-teal-50 border border-teal-200 text-teal-700 text-[10px] font-semibold px-1.5 py-0.5 rounded-md">
                    1 Month Free
                  </Badge>
                </button>
              </div>
            </div>
          )}

          {/* Non-refundable policy notice */}
          <div className="bg-[#FAFAFA] border border-slate-200 rounded-2xl p-3.5 text-center max-w-xl mx-auto select-none">
            <p className="text-[11px] text-slate-700 font-medium flex items-center justify-center gap-2">
              <ShieldCheck className="h-4 w-4 text-teal-600 shrink-0" />
              <span><strong>Policy Notice:</strong> All payments &amp; plan switches are final. Money is <strong>strictly non-refundable</strong> under any circumstances.</span>
            </p>
          </div>
        </ScrollFadeIn>

        {/* Pricing Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto w-full items-stretch">
          {PLANS.map((plan) => {
            const isActive = Boolean(userId && currentPlan === plan.id);
            const isPaidPlan = plan.id !== "free";
            const isRecommended = Boolean(plan.popular);

            const monthlyNum = parsePlanAmount(plan.priceMonthly);
            const quarterlyNum = parsePlanAmount(plan.priceYearly);
            const perMonthNum =
              billingCycle === "quarterly" && quarterlyNum > 0
                ? Math.round(quarterlyNum / 4)
                : monthlyNum;
            const billedQuarterlyNum = quarterlyNum > 0 ? quarterlyNum : monthlyNum * 3;

            const showOfferOnCard = isOfferActive && plan.id === "promax";

            return (
              <div
                key={plan.id}
                className={`relative flex flex-col justify-between rounded-2xl transition-colors duration-150 bg-white ${
                  isActive
                    ? "border-2 border-teal-600"
                    : "border border-slate-200 hover:border-teal-300"
                }`}
              >
                {/* Most Popular Badge */}
                {isRecommended && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-10">
                    <span className="bg-gradient-to-r from-teal-700 via-teal-600 to-teal-500 text-white px-3.5 py-1 font-semibold text-[10px] uppercase tracking-wider rounded-full select-none inline-block whitespace-nowrap">
                      Most popular
                    </span>
                  </div>
                )}

                <div className="p-6 flex-1 flex flex-col justify-between">
                  {/* Top Block: Badges, Title, Price, Divider & Features */}
                  <div className="space-y-5">
                    <div className="h-1" />

                    {/* Tier Title and Description */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-bold text-lg text-slate-900 select-none">
                          {plan.name}
                        </h3>
                        {showOfferOnCard && (
                          <span className="bg-teal-50 text-teal-700 border border-teal-200 text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0">
                            1 Month Free (Dec 25–Jan 1)
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 leading-relaxed font-normal min-h-[36px]">
                        {plan.description}
                      </p>
                    </div>

                    {/* Price Tag (exact final payment gateway price incl. 5% GST) */}
                    <div className="pt-1 space-y-1">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <span className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
                          {isPaidPlan ? formatINR(perMonthNum) : plan.priceMonthly}
                        </span>
                        <span className="text-xs text-slate-500 font-medium uppercase tracking-wider">
                          / {plan.periodMonthly}
                        </span>
                      </div>

                      {billingCycle === "quarterly" && isPaidPlan ? (
                        <p className="text-xs text-slate-500">
                          billed {formatINR(billedQuarterlyNum)} for 4 months (3 + 1 free, <span className="text-emerald-600 font-semibold">incl. 5% GST</span>)
                        </p>
                      ) : (
                        isPaidPlan && (
                          <p className="text-xs text-slate-500">
                            Billed monthly (<span className="text-emerald-600 font-semibold">incl. 5% GST</span>)
                          </p>
                        )
                      )}

                      {showOfferOnCard && (
                        <p className="text-[11px] font-mono font-medium text-teal-700">
                          Free 1 month on signups (Dec 25 – Jan 1) • Ends in {formatCompactCountdown(offerMsLeft)}
                        </p>
                      )}
                    </div>

                    {/* Clean Border Divider */}
                    <div className="border-t border-slate-200" />

                    {/* Feature Items List */}
                    <ul className="space-y-2.5">
                      {plan.features.map((feature, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-700 font-medium">
                          <Check className="h-4 w-4 shrink-0 text-teal-600 mt-0.5" />
                          <span className="leading-snug">{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Actions CTA Trigger */}
                  <div className="space-y-2 pt-5 mt-5 border-t border-slate-200">
                    {isActive && isPaidPlan && expiresAt && (
                      <div className="flex flex-col items-center justify-center gap-0.5 py-1 text-xs font-medium text-slate-500">
                        <span>
                          Plan ends: {new Date(expiresAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}
                        </span>
                      </div>
                    )}
                    <Button
                      disabled={isActive && !isOwner}
                      onClick={() => handlePlanAction(plan)}
                      className={`w-full font-semibold text-xs h-10 rounded-md transition-all ${
                        isActive && !isOwner
                          ? "bg-teal-50 border border-teal-200 text-teal-700 cursor-not-allowed opacity-90"
                          : plan.id === "premium"
                          ? "bg-gradient-to-r from-teal-700 via-teal-600 to-teal-500 hover:from-teal-800 hover:to-teal-600 text-white cursor-pointer"
                          : "bg-white border border-slate-200 hover:bg-slate-50 text-slate-900 cursor-pointer"
                      }`}
                    >
                      {isActive
                        ? isOwner
                          ? `Simulate ${plan.name} (Active)`
                          : "Current plan"
                        : !userId
                        ? !isPaidPlan
                          ? "Get Started Free"
                          : plan.cta
                        : !isPaidPlan
                        ? currentPlan && currentPlan !== "free"
                          ? "Switch to Free Plan"
                          : "Free Plan"
                        : isOwner
                        ? `Simulate ${plan.name}`
                        : currentPlan && currentPlan !== "free"
                        ? `Switch to ${plan.name}`
                        : plan.cta}
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* ₹10 One-Time 24-Hour Day Pass */}
        <ScrollFadeIn className="max-w-5xl mx-auto w-full">
          <div className="rounded-2xl border-2 border-rose-400/70 bg-gradient-to-r from-amber-50 via-rose-50 to-indigo-50 p-5 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-sm">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-indigo-600 via-purple-600 to-rose-500 text-white text-[10px] font-bold uppercase tracking-wider shadow-2xs">
                One-Time 24-Hour Day Pass
              </div>
              <h3 className="text-lg sm:text-xl font-extrabold text-slate-900">
                Try Full Access for Just ₹10 <span className="text-xs font-semibold text-rose-600">(Valid 24 Hours)</span>
              </h3>
              <p className="text-xs sm:text-sm text-slate-600">
                Get <strong>5 AI Resume Optimizations</strong> + <strong>Watermark-Free PDF &amp; DOCX Downloads</strong> for 24 hours. No subscription or auto-renewal.
              </p>
            </div>
            <Button
              type="button"
              onClick={async () => {
                if (!userId) {
                  router.push("/auth/login?redirect=/dashboard/pricing");
                  return;
                }
                setCheckoutLoading(true);
                try {
                  const orderRes = await fetch("/api/payment/create-order", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ planId: "daypass", billingCycle: "onetime" }),
                  });
                  const orderData = await orderRes.json().catch(() => ({}));
                  if (!orderRes.ok) throw new Error(orderData?.error || "Failed to initiate ₹10 Day Pass.");
                  const options = {
                    key: orderData.keyId,
                    amount: orderData.amount,
                    currency: orderData.currency || "INR",
                    name: "RoleFuse",
                    description: "24-Hour Day Pass (5 Credits + No Watermark)",
                    order_id: orderData.orderId,
                    prefill: { email: userEmail || undefined },
                    theme: { color: "#087F6E" },
                    handler: async (response: any) => {
                      const verifyRes = await fetch("/api/payment/verify", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          razorpay_order_id: response.razorpay_order_id,
                          razorpay_payment_id: response.razorpay_payment_id,
                          razorpay_signature: response.razorpay_signature,
                          planId: "daypass",
                          billingCycle: "onetime",
                        }),
                      });
                      if (!verifyRes.ok) {
                        showSiteMessage("error", "Payment verification failed.");
                        setCheckoutLoading(false);
                        return;
                      }
                      const verifyData = await verifyRes.json().catch(() => ({}));
                      localStorage.setItem(`fastHire_plan_${userId}`, "premium");
                      setCurrentPlan("premium");
                      window.dispatchEvent(
                        new CustomEvent("credits-updated", {
                          detail: { creditsRemaining: typeof verifyData.paidCredits === "number" ? verifyData.paidCredits : 5 },
                        })
                      );
                      showSiteMessage("success", `Payment successful! 24-Hour Day Pass activated with ${verifyData.paidCredits ?? 5} credits.`);
                      setCheckoutLoading(false);
                    },
                    modal: {
                      ondismiss: () => {
                        setCheckoutLoading(false);
                        if (userEmail) {
                          fetch("/api/payment/abandoned", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              planId: "daypass",
                              billingCycle: "onetime",
                              price: "₹10 (24-Hour Day Pass)",
                              email: userEmail,
                            }),
                          }).catch(() => {});
                        }
                      },
                    },
                  };
                  const rzp = new (window as any).Razorpay(options);
                  rzp.open();
                } catch (err: any) {
                  showSiteMessage("error", err?.message || "Could not start ₹10 Day Pass checkout.");
                  setCheckoutLoading(false);
                }
              }}
              disabled={checkoutLoading}
              className="w-full md:w-auto h-10 px-6 bg-gradient-to-r from-indigo-600 via-purple-600 to-rose-500 hover:from-indigo-700 hover:via-purple-700 hover:to-rose-600 text-white font-bold text-xs rounded-lg shrink-0 shadow-md cursor-pointer"
            >
              {checkoutLoading ? "Opening Checkout..." : "Get Pass ₹10"}
            </Button>
          </div>
        </ScrollFadeIn>

        {/* Security badges & Trust banners */}
        <div className="flex flex-col items-center justify-center gap-2 text-center mt-4 select-none max-w-lg mx-auto">
          <div className="flex items-center gap-1.5 text-xs text-slate-700 font-bold">
            <Lock className="h-4 w-4 text-[#087F6E]" />
            <span>256-Bit SSL Secure Razorpay Payments</span>
          </div>
          <p className="text-xs text-slate-500 max-w-sm leading-relaxed">
            RoleFuse processes transactions securely. You can downgrade, cancel, or switch billing cycles at any point from your billing profile page.
          </p>
        </div>

        {/* Divider line before FAQs */}
        <div className="border-t border-slate-200 my-4" />

        {/* FAQ SECTION (Accordion dropdowns list) */}
        <div className="max-w-3xl mx-auto w-full space-y-4 select-none">
          <div className="text-center space-y-2 mb-8">
            <h2 className="text-2xl sm:text-3xl font-bold text-[#111827] tracking-tight">Frequently Asked Questions</h2>
            <p className="text-sm sm:text-base text-[#526176]">Everything you need to know about RoleFuse subscriptions.</p>
          </div>

          <div className="space-y-3.5">
            {FAQ_ITEMS.map((faq, idx) => {
              const isOpen = openFAQIndex === idx;
              return (
                <div
                  key={idx}
                  className="border border-slate-200 bg-white rounded-2xl overflow-hidden transition-all duration-200 shadow-xs"
                >
                  <button
                    onClick={() => toggleFAQ(idx)}
                    className="w-full flex items-center justify-between p-5 text-left font-semibold text-sm sm:text-base text-[#111827] transition-colors cursor-pointer"
                  >
                    <span className="text-[#111827]">{faq.question}</span>
                    {isOpen ? (
                      <Minus className="h-4 w-4 text-[#087F6E] shrink-0 ml-3" />
                    ) : (
                      <Plus className="h-4 w-4 text-[#526176] shrink-0 ml-3" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="px-5 pb-5 text-sm sm:text-[15px] text-[#526176] font-normal leading-relaxed border-t border-[#DCE7E9] pt-4 select-text">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

      </main>

      {/* Winter Sale Claim Confirmation Modal */}
      {winterClaimedOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-center animate-in fade-in zoom-in-95 duration-150">
            <div className="h-12 w-12 rounded-2xl bg-teal-50 border border-teal-200 text-[#087F6E] flex items-center justify-center mx-auto">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-slate-900">
                Thank you for claiming benefits!
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                You will get your 1 Month Pro Max credits within 24 hrs.
              </p>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
              <a
                href="mailto:contact@rolefuse.in"
                className="text-[#087F6E] hover:underline font-medium"
              >
                Contact us
              </a>
              <button
                type="button"
                onClick={() => setWinterClaimedOpen(false)}
                className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECURE MOCK BILLING CHECKOUT DIALOG */}
      {isCheckoutOpen && selectedPlan && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="max-w-md w-full bg-white border border-slate-200 p-4 sm:p-6 rounded-2xl space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-200">

            {/* Header info */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-[#0d6e5a]" />
                <h3 className="font-extrabold text-slate-900 text-sm">
                  Razorpay Secure Checkout
                </h3>
              </div>
              <button
                onClick={() => setIsCheckoutOpen(false)}
                disabled={checkoutLoading}
                className="text-slate-400 hover:text-slate-700 font-bold text-xs"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleCheckoutSubmit} className="space-y-4 select-none">

              {/* Billing Cycle Toggle inside Checkout Modal */}
              <div className="flex items-center justify-between bg-slate-100 p-1 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => handleBillingCycleChange("monthly")}
                  className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
                    billingCycle === "monthly"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Monthly ({selectedPlan.priceMonthly}/mo)
                </button>
                <button
                  type="button"
                  onClick={() => handleBillingCycleChange("quarterly")}
                  className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
                    billingCycle === "quarterly"
                      ? "bg-white text-[#0d6e5a] shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  3 Months + 1 Free ({selectedPlan.priceYearly})
                </button>
              </div>

              {/* Reference Image Style Itemized Order Summary Card */}
              {(() => {
                const basePrice = selectedPlan.id === "premium"
                  ? (billingCycle === "monthly" ? 99 : 297)
                  : (billingCycle === "monthly" ? 199 : 597);
                const gstAndFee = selectedPlan.id === "premium"
                  ? (billingCycle === "monthly" ? 5 : 15)
                  : (billingCycle === "monthly" ? 10 : 30);
                const totalPayable = basePrice + gstAndFee;

                return (
                  <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-4">
                    <div className="space-y-2.5">
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-slate-500 font-medium">
                          {selectedPlan.name} — {billingCycle === "quarterly" ? "3 Months + 1 Month Free (120 Days)" : "Monthly Plan (30 Days)"}
                        </span>
                        <span className="font-semibold text-slate-900">₹{basePrice.toLocaleString()}</span>
                      </div>

                      <div className="flex justify-between items-center text-xs">
                        <span className="text-slate-500 font-medium">Taxes &amp; Fees (5% GST)</span>
                        <span className="font-semibold text-slate-900">₹{gstAndFee.toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="border-t border-slate-200 pt-3 flex justify-between items-center">
                      <span className="font-extrabold text-slate-900 text-sm">Total Amount</span>
                      <span className="font-black text-[#0d6e5a] text-xl">
                        ₹{totalPayable.toLocaleString()}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Secure Trust Badge */}
              <div className="flex items-center justify-center gap-1.5 text-[10px] text-slate-500 font-semibold bg-slate-50 py-2.5 px-3 rounded-xl border border-slate-200">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>256-Bit SSL Encrypted &bull; Razorpay PCI-DSS Secured</span>
              </div>

              {/* Submit actions */}
              <Button
                type="submit"
                disabled={checkoutLoading}
                className="w-full bg-[#0d6e5a] hover:bg-[#094d3f] text-white font-extrabold text-sm h-12 rounded-xl flex items-center justify-center gap-2 shadow-sm transition-colors"
              >
                {checkoutLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Opening Razorpay Gateway...
                  </>
                ) : (
                  <>
                    Proceed to Pay ₹{selectedPlan.id === "premium" ? (billingCycle === "monthly" ? "104" : "312") : (billingCycle === "monthly" ? "209" : "627")}
                  </>
                )}
              </Button>

            </form>
          </div>
        </div>
      )}

      {/* OFFICIAL GST INVOICE DOWNLOAD MODAL */}
      {invoiceData && (
        <GstInvoiceModal
          isOpen={isInvoiceOpen}
          onClose={() => setIsInvoiceOpen(false)}
          invoice={invoiceData}
        />
      )}

      {/* RICH PAYMENT SUCCESS CONFIRMATION MODAL */}
      {successDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Top header accent */}
            <div className="bg-gradient-to-r from-[#0d6e5a] to-emerald-600 p-6 text-white text-center">
              <div className="w-14 h-14 rounded-full bg-white/20 border-2 border-white/40 flex items-center justify-center mx-auto mb-3 shadow-inner">
                <CheckCircle2 className="h-8 w-8 text-white" />
              </div>
              <h3 className="text-xl font-black tracking-tight">Payment Successful!</h3>
              <p className="text-xs text-emerald-100 font-medium mt-1">
                Your account is upgraded to RoleFuse {successDetails.planName}
              </p>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              {/* Order Summary Receipt Box */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Plan Purchased:</span>
                  <span className="font-bold text-slate-900">{successDetails.planName}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Amount Paid:</span>
                  <span className="font-black text-[#0d6e5a] text-sm">₹{successDetails.amount.toLocaleString()}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Access Duration:</span>
                  <span className="font-bold text-slate-700">{successDetails.cycle}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Renewal Mode:</span>
                  <span className="font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 text-[10px]">
                    Safe One-Time &bull; No Auto-Debits
                  </span>
                </div>
                <div className="flex justify-between items-center border-t border-slate-200/80 pt-2 text-[11px]">
                  <span className="text-slate-400">Payment ID:</span>
                  <span className="font-mono text-slate-600 truncate max-w-[170px]">{successDetails.paymentId}</span>
                </div>
              </div>

              {/* What is Unlocked Box */}
              <div className="space-y-1.5">
                <h4 className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">Features Unlocked Right Now:</h4>
                <div className="grid grid-cols-1 gap-1.5 text-xs text-slate-700">
                  <div className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>{successDetails.planId === "premium" ? "15 AI Optimizations per month" : "Unlimited AI Resume Optimizations"}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>{successDetails.planId === "premium" ? "5 PDF/DOCX downloads" : "30 Pro ATS-Formatted PDF Downloads"}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>AI Bullet Point Improver &amp; Learning Roadmaps</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>Tailored Cover Letter Generator</span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex flex-col sm:flex-row gap-2">
                <Button
                  onClick={() => {
                    setSuccessDetails(null);
                    router.push("/dashboard");
                    router.refresh();
                  }}
                  className="flex-1 bg-[#0d6e5a] hover:bg-[#094d3f] text-white font-bold text-xs h-10 rounded-xl flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <span>Go to Dashboard</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button
                  onClick={() => {
                    setSuccessDetails(null);
                    router.push("/dashboard/billing");
                  }}
                  variant="outline"
                  className="border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs h-10 rounded-xl"
                >
                  View Invoices
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CENTERED DOWNGRADE CONFIRMATION MODAL */}
      {showDowngradeModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-slate-200 p-6 rounded-2xl space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150 select-none">
            <div>
              <h3 className="font-extrabold text-slate-900 text-sm">Downgrade to Free Plan</h3>
              <p className="text-xs text-slate-500 mt-0.5">Are you sure you want to switch to the Free Career Tier?</p>
            </div>

            <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 p-3 rounded-xl font-medium">
              Free plan limits will take effect immediately. Features exclusive to Pro and Pro Max will be locked.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setShowDowngradeModal(false)}
                className="text-slate-600 hover:text-slate-900 text-xs font-semibold px-4 h-9 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={executeDowngradeToFree}
                className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold px-4 h-9 rounded-xl shadow-sm transition-colors cursor-pointer"
              >
                Downgrade
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
