"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useResumeStore } from "@/store/useResumeStore";
import { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  BriefcaseBusiness,
  LogOut,
  ChevronDown,
  Compass,
  History,
  CreditCard,
  HelpCircle,
  MessageSquare,
  Lock,
  FileText,
  Sparkles,
  IndianRupee,
  Gift,
  Menu,
  X,
  Zap,
  ShieldCheck,
  CheckCircle2,
  Search,
  LayoutTemplate,
  FileCheck,
  Type,
  Key,
  AlertTriangle,
  BookOpen,
  Bot,
  Target,
  Star,
} from "lucide-react";
import { LinkedInIcon } from "@/components/icons/LinkedInIcon";
import { GeminiIcon } from "@/components/icons/GeminiIcon";
import Logo from "@/components/Logo";
import { useOffer } from "@/components/useOffer";
import { CreditInfo } from "@/types";
import { toast } from "react-hot-toast";
import SupportChatbot from "@/components/SupportChatbot";

import FeedbackToast from "@/components/FeedbackToast";
import { ReferralModal } from "@/components/ReferralModal";
import { DemoVideoModal } from "@/components/DemoVideoModal";
import { DataPreferencesModal } from "@/components/DataPreferencesModal";
import UpgradePaywallModal from "@/components/UpgradePaywallModal";
import { useUpgradeModalStore } from "@/store/useUpgradeModalStore";
import {
  NotificationBell,
  MonthlyNotificationModal,
} from "@/components/NotificationCenter";

interface NavbarProps {
  refreshKey?: number;
  hideNav?: boolean;
}

export default function Navbar({ refreshKey = 0, hideNav = false }: NavbarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith("sb-") && key.endsWith("-auth-token")) {
          const raw = localStorage.getItem(key);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed?.user) {
              setUser(parsed.user as User);
              break;
            }
          }
        }
      }
    } catch {}
  }, []);
  const [credits, setCredits] = useState<CreditInfo | null>(null);
  const [creditsLoaded, setCreditsLoaded] = useState(false);
  const { mounted: offerMounted, status: offerStatus } = useOffer();
  const isDec25OfferLive = offerMounted && offerStatus === "active";
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [isReferralOpen, setIsReferralOpen] = useState(false);
  const [isDemoModalOpen, setIsDemoModalOpen] = useState(false);
  const [isDataPreferencesOpen, setIsDataPreferencesOpen] = useState(false);

  // Centered Middle Dropdown state
  const [activeMenu, setActiveMenu] = useState<"products" | "ats" | "resources" | null>(null);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const productsNavRef = useRef<HTMLDivElement>(null);
  const atsNavRef = useRef<HTMLDivElement>(null);
  const resourcesNavRef = useRef<HTMLDivElement>(null);

  // Google Profile Picture extraction
  const userAvatarUrl =
    user?.user_metadata?.avatar_url ||
    user?.user_metadata?.picture ||
    (user as any)?.identities?.[0]?.identity_data?.avatar_url ||
    (user as any)?.identities?.[0]?.identity_data?.picture ||
    null;

  // Determine if on landing page or public pages vs dashboard internal
  const isDashboardSubpage =
    pathname.startsWith("/dashboard") &&
    pathname !== "/dashboard/pricing";

  // Close menus on route change
  useEffect(() => {
    setIsMobileMenuOpen(false);
    setIsDropdownOpen(false);
    setActiveMenu(null);
  }, [pathname]);

  // Listen for global popup events so only one menu / widget / dialog is open at a time
  useEffect(() => {
    const handleClosePopups = (e: any) => {
      if (e.detail?.source !== "profile") {
        setIsDropdownOpen(false);
      }
      if (e.detail?.source !== "mobile-menu") {
        setIsMobileMenuOpen(false);
      }
      if (e.detail?.source !== "feedback") {
        setIsFeedbackOpen(false);
      }
    };
    window.addEventListener("rolefuse_close_popups", handleClosePopups);
    return () => window.removeEventListener("rolefuse_close_popups", handleClosePopups);
  }, []);

  // Lock body scroll when mobile menu open
  useEffect(() => {
    document.body.style.overflow = isMobileMenuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isMobileMenuOpen]);

  useEffect(() => {
    const handleOpenDemo = () => setIsDemoModalOpen(true);
    const handleOpenDataPref = () => setIsDataPreferencesOpen(true);
    const handleOpenFeedback = () => setIsFeedbackOpen(true);
    window.addEventListener("open-demo-video", handleOpenDemo);
    window.addEventListener("open-data-preferences", handleOpenDataPref);
    window.addEventListener("open-feedback-toast", handleOpenFeedback);
    return () => {
      window.removeEventListener("open-demo-video", handleOpenDemo);
      window.removeEventListener("open-data-preferences", handleOpenDataPref);
      window.removeEventListener("open-feedback-toast", handleOpenFeedback);
    };
  }, []);

  // Sync auth state
  useEffect(() => {
    async function getSessionUser() {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (sessionData?.session?.user) {
          setUser(sessionData.session.user);
        }
        const { data } = await supabase.auth.getUser();
        if (data?.user) {
          setUser(data.user);
        }
      } catch (err) {
      } finally {
        setCreditsLoaded(true);
      }
    }
    getSessionUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event: any, session: any) => {
      setUser(session?.user ?? null);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  // Fetch credits
  useEffect(() => {
    if (!user) return;
    const userId = user.id;

    // Immediately load cached plan from localStorage to avoid UI flash
    const cachedPlan = localStorage.getItem(`fastHire_plan_${userId}`);
    if (cachedPlan === "premium" || cachedPlan === "promax" || cachedPlan === "owner") {
      const isOwnerCached = cachedPlan === "owner";
      const isProMaxCached = cachedPlan === "promax";
      setCredits(
        (prev) =>
          prev || {
            isOwner: isOwnerCached,
            paidCredits: isOwnerCached ? 999999 : isProMaxCached ? 60 : 20,
            freeRemaining: isOwnerCached ? 999999 : isProMaxCached ? 60 : 20,
            freeUsed: 0,
            resetAt: new Date().toISOString(),
            planId: cachedPlan,
          }
      );
    }

    async function fetchCredits() {
      try {
        const res = await fetch(`/api/credits?t=${Date.now()}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setCredits(data);
          if (userId) {
            if (data.isOwner) {
              localStorage.setItem(`fastHire_plan_${userId}`, "owner");
            } else if (data.planId === "promax") {
              localStorage.setItem(`fastHire_plan_${userId}`, "promax");
            } else if (data.planId === "premium" || data.isFirst50) {
              localStorage.setItem(`fastHire_plan_${userId}`, "premium");
            } else {
              localStorage.setItem(`fastHire_plan_${userId}`, "free");
            }
          }
        }
      } catch (err) {
      } finally {
        setCreditsLoaded(true);
      }
    }
    fetchCredits();

    const handleCreditsUpdated = (e?: any) => {
      if (typeof e?.detail?.creditsRemaining === "number") {
        const newRem = e.detail.creditsRemaining;
        setCredits((prev) =>
          prev
            ? {
                ...prev,
                paidCredits: prev.isOwner ? 999999 : newRem,
                freeRemaining: prev.isOwner ? 999999 : newRem,
              }
            : prev
        );
      }
      fetchCredits();
    };
    window.addEventListener("credits-updated", handleCreditsUpdated);
    return () => {
      window.removeEventListener("credits-updated", handleCreditsUpdated);
    };
  }, [user, refreshKey]);

  // Click outside listener for profile and centered dropdowns
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
      if (
        productsNavRef.current &&
        !productsNavRef.current.contains(event.target as Node) &&
        atsNavRef.current &&
        !atsNavRef.current.contains(event.target as Node) &&
        resourcesNavRef.current &&
        !resourcesNavRef.current.contains(event.target as Node)
      ) {
        setActiveMenu(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleSignOut = () => {
    if (typeof window !== "undefined") {
      sessionStorage.clear();
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (
            k &&
            !k.startsWith("fastHire_jobs_") &&
            (k.startsWith("sb-") ||
              k.startsWith("fastHire_") ||
              k === "fasthire-resume-storage")
          ) {
            localStorage.removeItem(k);
          }
        }
      } catch {}

      // Clear all supabase cookies on the domain
      try {
        document.cookie.split(";").forEach((cookie) => {
          const eqPos = cookie.indexOf("=");
          const name = eqPos > -1 ? cookie.substr(0, eqPos).trim() : cookie.trim();
          if (name.startsWith("sb-")) {
            document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;`;
          }
        });
      } catch {}
    }

    useResumeStore.getState().reset();
    setIsDropdownOpen(false);
    setIsMobileMenuOpen(false);

    try {
      void supabase.auth.signOut();
    } catch {}

    // Redirect directly to landing page ("/") without waiting for async auth listeners
    window.location.replace("/");
  };

  const handleProtectedNavigate = async (path: string) => {
    setActiveMenu(null);
    let currentUser = user;
    if (!currentUser) {
      try {
        const { data } = await supabase.auth.getSession();
        currentUser = data?.session?.user ?? null;
      } catch (e) {}
    }
    if (!currentUser) {
      router.push(`/auth/login?redirect=${encodeURIComponent(path)}`);
    } else {
      router.push(path);
    }
  };

  // Nav links definitions for dashboard internal view
  const dashboardLinks = [
    { label: "Optimize", href: "/dashboard", icon: <GeminiIcon className="h-4 w-4" /> },
    { label: "Resumes", href: "/dashboard/resumes", icon: <FileText className="h-4 w-4" /> },
    { label: "Job Tracker", href: "/dashboard/job-tracker", icon: <BriefcaseBusiness className="h-4 w-4" strokeWidth={1.75} /> },
    { label: "History", href: "/dashboard/history", icon: <History className="h-4 w-4" /> },
    { label: "Pricing", href: "/dashboard/pricing", icon: <IndianRupee className="h-4 w-4" /> },
    {
      label: "LinkedIn Optimizer",
      href: "/dashboard/linkedin-optimizer",
      icon: <LinkedInIcon className="h-4 w-4" />,
      badge: "MAX",
    },
    {
      label: "Cover Letter Studio",
      href: "/dashboard/cover-letter",
      icon: <FileText className="h-4 w-4" />,
    },
    {
      label: "AI Coach",
      href: "/dashboard/mock-interview",
      icon: <Target className="h-4 w-4" />,
      badge: "MAX",
    },
  ];

  // Calculations for credit percentage and plan
  const isOwner = credits?.isOwner;
  const isProMax = !isOwner && credits?.planId === "promax";
  const isPremium =
    !isOwner && !isProMax && (credits?.planId === "premium" || credits?.isFirst50 || (credits?.paidCredits ?? 0) > 0);
  const isPaid = isOwner || isProMax || isPremium;
  const totalFree = isOwner ? 9999 : isProMax ? 60 : isPremium ? 20 : 2;
  const freeRemaining = isOwner ? 9999 : Math.min(totalFree, credits?.freeRemaining ?? totalFree);

  const planLabel = isOwner
    ? "Owner Unlimited"
    : isProMax
    ? "Pro Max"
    : isPremium
    ? "Premium Pro"
    : "Free Career Tier";

  const creditsDisplay = !creditsLoaded
    ? "..."
    : isOwner
    ? "Unlimited"
    : `${freeRemaining} left`;

  // Filter out features not accessible for Free and Pro users (e.g. LinkedIn Optimizer, Cover Letter Studio, AI Coach)
  // Only Pro Max and Owner can access and view these tools in the dashboard navigation bar.
  const visibleDashboardLinks = dashboardLinks.filter((link) => {
    if (isOwner || isProMax) return true;
    if (
      link.href === "/dashboard/linkedin-optimizer" ||
      link.href === "/dashboard/cover-letter" ||
      link.href === "/dashboard/mock-interview"
    ) {
      return false;
    }
    return true;
  });

  const handleNavbarUpgradeClick = () => {
    if (isPremium) {
      useUpgradeModalStore.getState().openModal({
        badge: "PRO MAX",
        title: "Upgrade to Pro Max",
        description:
          "Unlock 60 AI optimizations every month, priority ATS scoring, and high-performance resume analysis.",
      });
    } else {
      useUpgradeModalStore.getState().openModal({
        badge: "PRO",
        title: "Upgrade to Premium Pro",
        description:
          freeRemaining <= 0
            ? "You've used all 2 free resume optimizations. Upgrade to Premium Pro for 20 monthly optimizations, unlimited PDF & DOCX downloads, and full ATS features."
            : "Get 20 AI resume optimizations/month, unlimited PDF & DOCX downloads, and priority features.",
      });
    }
  };

  // Authenticated users on app/product/resource/pricing routes use DashboardShell (unified sidebar + top bar + profile)
  const usesDashboardShell =
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/products") ||
    pathname.startsWith("/resources") ||
    pathname.startsWith("/pricing") ||
    pathname.startsWith("/ats-resume");

  if (usesDashboardShell && user) {
    return null;
  }

  return (
    <>
      <nav className="border-b border-slate-200 bg-white text-slate-900 sticky top-0 z-50 select-none">
        <div className="mx-auto max-w-[1536px] 2xl:max-w-[1680px] px-4 sm:px-8 lg:px-12">
          <div className="flex h-16 items-center justify-between relative">
            {/* Left: Brand logo & Dashboard internal navigation */}
            <div className="flex items-center gap-7">
              {/* Brand Logo */}
              <Link href="/" className="flex items-center group select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded-lg">
                <Logo />
              </Link>

              {/* Inside Dashboard: Direct subpage tabs */}
              {isDashboardSubpage && user && !hideNav && (
                <div className="hidden md:flex items-center gap-1 h-16 ml-1 overflow-x-auto no-scrollbar">
                  {visibleDashboardLinks.map((link) => {
                    const isActive = pathname === link.href;
                    return (
                      <Link
                        key={link.label}
                        href={link.href}
                        onClick={(e: React.MouseEvent) => {
                          if (link.badge && !isOwner && !isProMax) {
                            e.preventDefault();
                            useUpgradeModalStore.getState().openModal({
                              badge: "PRO MAX",
                              title: `Unlock ${link.label}`,
                              description: `${link.label} is exclusively available for Pro Max members. Upgrade to Pro Max to get full access.`,
                            });
                            return;
                          }
                          if (link.href === "/dashboard" && typeof window !== "undefined") {
                            window.dispatchEvent(new CustomEvent("open-optimize-editor"));
                          }
                        }}
                        className={`relative flex items-center h-full px-2.5 lg:px-3 text-sm font-semibold select-none whitespace-nowrap shrink-0 ${
                          link.badge && !isOwner && !isProMax
                            ? "text-slate-400 opacity-60 cursor-pointer"
                            : isActive
                            ? "text-[#111827] font-bold"
                            : "text-[#526176] hover:text-[#111827] transition-colors"
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <span>{link.label}</span>
                          {link.badge && !isOwner && !isProMax && (
                            <span className="text-[9px] font-bold text-slate-700 bg-slate-100 border border-slate-200/90 px-1.5 py-0.5 rounded-full tracking-normal leading-none inline-flex items-center">
                              {link.badge}
                            </span>
                          )}
                        </span>
                        {isActive && (
                          <span className="absolute bottom-0 left-2.5 right-2.5 lg:left-3 lg:right-3 h-[2px] bg-[#087F6E] rounded-full" />
                        )}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            {/* ────────────────────────────────────────────────────────── */}
            {/* Desktop Navigation Links (Centered in Middle on Landing)   */}
            {/* ────────────────────────────────────────────────────────── */}
            {!isDashboardSubpage && (
              <div className="hidden md:flex items-center gap-1.5 h-16 absolute left-1/2 -translate-x-1/2">
                {/* 1. Products (Hover Middle Box + Direct Link to /products) */}
                <div
                  ref={productsNavRef}
                  className="relative"
                  onMouseEnter={() => setActiveMenu("products")}
                  onMouseLeave={() => setActiveMenu(null)}
                >
                  <Link
                    href="/products"
                    className={`flex items-center gap-1 px-3 py-2 text-[14px] font-medium transition-colors cursor-pointer rounded-lg ${
                      pathname === "/products" || activeMenu === "products"
                        ? "text-[#087F6E] bg-teal-50 font-semibold"
                        : "text-[#526176] hover:text-[#111827] hover:bg-slate-50"
                    }`}
                  >
                    <span>Products</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${
                        activeMenu === "products" ? "rotate-180 text-[#087F6E]" : "text-slate-400"
                      }`}
                    />
                  </Link>

                    {/* Centered Middle Box matching Resources */}
                    {activeMenu === "products" && (
                      <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1 w-[720px] max-w-[95vw] bg-white border border-slate-200 rounded-3xl shadow-2xl p-4 sm:p-5 z-50 animate-in fade-in zoom-in-95 duration-150">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pb-3.5">
                          <button
                            onClick={() => {
                              setActiveMenu(null);
                              router.push(user ? "/dashboard" : "/ats-optimizer");
                            }}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <Sparkles className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                AI Resume Optimizer
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                Tailor resume to target JD with AI.
                              </div>
                            </div>
                          </button>

                          <button
                            onClick={() => {
                              setActiveMenu(null);
                              if (user) {
                                router.push("/dashboard/ats-checker");
                              } else {
                                router.push("/ats-checker");
                              }
                            }}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <Search className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                ATS Resume Scanner
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                Check ATS score &amp; missing keywords.
                              </div>
                            </div>
                          </button>

                          <button
                            onClick={() => {
                              setActiveMenu(null);
                              router.push(user ? "/dashboard/resumes" : "/resume-builder");
                            }}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <FileText className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                AI Resume Builder
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                Build structured ATS-compliant resumes.
                              </div>
                            </div>
                          </button>

                          <button
                            onClick={() => {
                              setActiveMenu(null);
                              router.push(user ? "/dashboard/cover-letter" : "/products");
                            }}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <FileCheck className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                AI Cover Letter Studio
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                One-click personalized tailored letters.
                              </div>
                            </div>
                          </button>

                          <button
                            onClick={() => {
                              if (!user) {
                                setActiveMenu(null);
                                router.push("/products");
                                return;
                              }
                              if (!isOwner && !isProMax) {
                                setActiveMenu(null);
                                useUpgradeModalStore.getState().openModal({
                                  badge: "PRO MAX",
                                  title: "Unlock AI Mock Interview Coach",
                                  description:
                                    "AI Mock Interview Coach is exclusively available for Pro Max members. Upgrade to Pro Max to simulate role-specific STAR questions and get instant AI feedback.",
                                });
                                return;
                              }
                              handleProtectedNavigate("/dashboard/mock-interview");
                            }}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <Target className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                  AI Mock Interview Coach
                                </span>
                                {user && !isOwner && !isProMax && (
                                  <span className="text-[10px] font-semibold text-slate-800 bg-slate-100 border border-slate-200/80 px-2 py-0.5 rounded-full shrink-0 tracking-normal inline-flex items-center">
                                    MAX
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                Practice questions with STAR scoring.
                              </div>
                            </div>
                          </button>

                          <button
                            onClick={() => {
                              if (!user) {
                                setActiveMenu(null);
                                router.push("/products");
                                return;
                              }
                              if (!isOwner && !isProMax) {
                                setActiveMenu(null);
                                useUpgradeModalStore.getState().openModal({
                                  badge: "MAX",
                                  title: "Unlock LinkedIn Profile Optimizer",
                                  description:
                                    "LinkedIn Profile Optimizer is exclusively available for Pro Max members. Upgrade to Pro Max to optimize your headline, bio, and recruiter search rankings.",
                                });
                                return;
                              }
                              handleProtectedNavigate("/dashboard/linkedin-optimizer");
                            }}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <LinkedInIcon className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                  LinkedIn Profile Optimizer
                                </span>
                                {user && !isOwner && !isProMax && (
                                  <span className="text-[10px] font-semibold text-slate-800 bg-slate-100 border border-slate-200/80 px-2 py-0.5 rounded-full shrink-0 tracking-normal inline-flex items-center">
                                    MAX
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                Headlines, All-Star bio &amp; recruiter SEO.
                              </div>
                            </div>
                          </button>

                          <button
                            onClick={() => {
                              setActiveMenu(null);
                              router.push(user ? "/dashboard/job-tracker" : "/products");
                            }}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <BriefcaseBusiness className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" strokeWidth={1.75} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                Job Application Tracker
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                Track applications in Kanban pipeline.
                              </div>
                            </div>
                          </button>

                          <button
                            onClick={() => {
                              setActiveMenu(null);
                              router.push(user ? "/dashboard/history" : "/products");
                            }}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <History className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                Resume History &amp; Downloads
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                Compare past scans &amp; re-download PDFs.
                              </div>
                            </div>
                          </button>
                        </div>

                        {/* Bottom Action Button for Products */}
                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                          <Link href="/products" onClick={() => setActiveMenu(null)}>
                            <button
                              type="button"
                              className="bg-[#087F6E] hover:bg-[#065F53] text-white font-bold text-xs py-2 px-5 rounded-md transition-all cursor-pointer shadow-xs"
                            >
                              Explore All Products
                            </button>
                          </Link>
                          <Link
                            href="/resume-builder"
                            onClick={() => setActiveMenu(null)}
                            className="text-xs font-semibold text-[#087F6E] hover:underline"
                          >
                            Open Resume Builder &rarr;
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 2. ATS Resume (Hover Middle Box + Direct Link to /ats-resume) */}
                  <div
                    ref={atsNavRef}
                    className="relative"
                    onMouseEnter={() => setActiveMenu("ats")}
                    onMouseLeave={() => setActiveMenu(null)}
                  >
                    <Link
                      href="/ats-resume"
                      className={`flex items-center gap-1 px-3 py-2 text-[14px] font-medium transition-colors cursor-pointer rounded-lg ${
                        pathname === "/ats-resume" || activeMenu === "ats"
                          ? "text-[#087F6E] bg-teal-50 font-semibold"
                          : "text-[#526176] hover:text-[#111827] hover:bg-slate-50"
                      }`}
                    >
                      <span>ATS Resume</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 ${
                          activeMenu === "ats" ? "rotate-180 text-[#087F6E]" : "text-slate-400"
                        }`}
                      />
                    </Link>

                    {/* Centered Middle Box */}
                    {activeMenu === "ats" && (
                      <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1 w-[640px] max-w-[95vw] bg-white border border-slate-200 rounded-3xl shadow-2xl p-4 sm:p-5 z-50 animate-in fade-in zoom-in-95 duration-150">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pb-3.5">
                          <button
                            onClick={() => {
                              setActiveMenu(null);
                              if (user) {
                                router.push("/dashboard/ats-checker");
                              } else {
                                router.push("/ats-checker");
                              }
                            }}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <Search className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                Resume Scanner
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                Test resume against ATS filters.
                              </div>
                            </div>
                          </button>

                          <button
                            onClick={() => {
                              setActiveMenu(null);
                              router.push(user ? "/dashboard/resumes" : "/resume-builder");
                            }}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <FileText className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                ATS Resume Builder
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                Build single-column parser-safe resume.
                              </div>
                            </div>
                          </button>

                          <Link
                            href="/ats-resume#templates"
                            onClick={() => setActiveMenu(null)}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <LayoutTemplate className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                ATS Resume Templates
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                4 verified parser-safe layouts.
                              </div>
                            </div>
                          </Link>

                          <Link
                            href="/ats-resume#rules"
                            onClick={() => setActiveMenu(null)}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <ShieldCheck className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                The 5 Golden Rules of ATS
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                Layout rules to avoid silent rejection.
                              </div>
                            </div>
                          </Link>
                        </div>

                        {/* Bottom Action Button for ATS Resume */}
                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveMenu(null);
                              if (user) {
                                router.push("/dashboard/ats-checker");
                              } else {
                                router.push("/ats-checker");
                              }
                            }}
                            className="bg-[#087F6E] hover:bg-[#065F53] text-white font-bold text-xs py-2 px-5 rounded-md transition-all cursor-pointer shadow-xs"
                          >
                            Check ATS Score
                          </button>
                          <Link
                            href="/ats-resume"
                            onClick={() => setActiveMenu(null)}
                            className="text-xs font-semibold text-[#087F6E] hover:underline"
                          >
                            Open ATS Resume Hub &rarr;
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 3. Pricing */}
                  <Link
                    href={user ? "/dashboard/pricing" : "/pricing"}
                    className={`relative px-3 py-2 text-[14px] font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 ${
                      pathname === "/dashboard/pricing" || pathname === "/pricing"
                        ? "text-[#087F6E] bg-teal-50 font-semibold"
                        : "text-[#526176] hover:text-[#111827] hover:bg-slate-50"
                    }`}
                  >
                    <span>Pricing</span>
                    {isDec25OfferLive && (
                      <span className="inline-flex items-center px-1.5 py-[1px] rounded-[4px] bg-[#FF1E6E] text-white text-[9px] font-black uppercase tracking-tight -skew-x-6 shadow-2xs leading-tight">
                        99% OFF
                      </span>
                    )}
                  </Link>

                  {/* 4. Resources (Hover Middle Box + Direct Link to /resources - Displays all 9 resources from image) */}
                  <div
                    ref={resourcesNavRef}
                    className="relative"
                    onMouseEnter={() => setActiveMenu("resources")}
                    onMouseLeave={() => setActiveMenu(null)}
                  >
                    <Link
                      href="/resources"
                      className={`flex items-center gap-1 px-3 py-2 text-[14px] font-medium transition-colors cursor-pointer rounded-lg ${
                        pathname.startsWith("/resources") || activeMenu === "resources"
                          ? "text-[#087F6E] bg-teal-50 font-semibold"
                          : "text-[#526176] hover:text-[#111827] hover:bg-slate-50"
                      }`}
                    >
                      <span>Resources</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 ${
                          activeMenu === "resources" ? "rotate-180 text-[#087F6E]" : "text-slate-400"
                        }`}
                      />
                    </Link>

                    {/* Centered Middle Box matching Resources Screenshot */}
                    {activeMenu === "resources" && (
                      <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1 w-[720px] max-w-[95vw] bg-white border border-slate-200 rounded-3xl shadow-2xl p-4 sm:p-5 z-50 animate-in fade-in zoom-in-95 duration-150">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pb-3.5">
                          <Link
                            href="/resources/how-ats-works"
                            onClick={() => setActiveMenu(null)}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <Search className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                How ATS Software Works
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                How recruiters screen resumes.
                              </div>
                            </div>
                          </Link>

                          <Link
                            href="/resources/resume-keywords"
                            onClick={() => setActiveMenu(null)}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <Key className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                Resume Keywords
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                Add the keywords ATS scans for.
                              </div>
                            </div>
                          </Link>

                          <Link
                            href="/resources/ats-formatting-mistakes"
                            onClick={() => setActiveMenu(null)}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <AlertTriangle className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                ATS Formatting Mistakes
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                Formatting errors ATS can't read.
                              </div>
                            </div>
                          </Link>

                          <Link
                            href="/resources/best-resume-fonts"
                            onClick={() => setActiveMenu(null)}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <Type className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                Best Resume Fonts
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                The best fonts for an ATS resume.
                              </div>
                            </div>
                          </Link>

                          <Link
                            href="/resources/chatgpt-resume"
                            onClick={() => setActiveMenu(null)}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <Bot className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                ChatGPT Resume
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                Write your resume with ChatGPT.
                              </div>
                            </div>
                          </Link>

                          <Link
                            href="/resources/tailor-resume"
                            onClick={() => setActiveMenu(null)}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <Target className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                Tailor Your Resume to the Job
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                Match your resume to each job post.
                              </div>
                            </div>
                          </Link>

                          <Link
                            href="/resources/convert-resume-ats"
                            onClick={() => setActiveMenu(null)}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <FileCheck className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                Convert Resume to ATS Format
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                Make any resume ATS-ready.
                              </div>
                            </div>
                          </Link>

                          <Link
                            href="/resources/best-free-resume-builders"
                            onClick={() => setActiveMenu(null)}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <Star className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                Best Free Resume Builders
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                Free resume builders, compared.
                              </div>
                            </div>
                          </Link>

                          <Link
                            href="/resources/blog"
                            onClick={() => setActiveMenu(null)}
                            className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-teal-50/70 transition-colors text-left group cursor-pointer"
                          >
                            <div className="h-7 w-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-[#087F6E] transition-colors">
                              <BookOpen className="h-3.5 w-3.5 text-[#087F6E] group-hover:text-white transition-colors" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-[#087F6E] transition-colors line-clamp-1">
                                RoleFuse Career Blog
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                                Advice and guides for job seekers.
                              </div>
                            </div>
                          </Link>
                        </div>

                        {/* Bottom Action Button for Resources */}
                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                          <Link href="/resources" onClick={() => setActiveMenu(null)}>
                            <button
                              type="button"
                              className="bg-[#087F6E] hover:bg-[#065F53] text-white font-bold text-xs py-2 px-5 rounded-md transition-all cursor-pointer shadow-xs"
                            >
                              Explore All Resources
                            </button>
                          </Link>
                          <Link
                            href={user ? "/dashboard/ats-checker" : "/ats-checker"}
                            onClick={() => setActiveMenu(null)}
                            className="text-xs font-semibold text-[#087F6E] hover:underline"
                          >
                            Check ATS Score
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

            {/* Right Section Actions */}
            <div className="flex items-center gap-2 sm:gap-3">
              {user ? (
                <>
                  {/* Dynamic Plan-based Upgrade Text Link (No box) */}
                  {!isOwner && !isProMax && pathname.startsWith("/dashboard") && (
                    <button
                      type="button"
                      onClick={handleNavbarUpgradeClick}
                      className="hidden sm:inline-flex text-xs sm:text-sm font-bold text-[#087F6E] hover:text-[#065F53] hover:underline transition-colors cursor-pointer px-1 py-1"
                      title="Upgrade your plan"
                    >
                      Upgrade?
                    </button>
                  )}

                  {/* Broadcast & App Notification Bell - strictly for logged-in users after login inside dashboard */}
                  {user && pathname.startsWith("/dashboard") && (
                    <NotificationBell credits={credits} userEmail={user?.email} />
                  )}

                  {/* Profile Button with Google Avatar & Credits Ring */}
                  <div className="relative" ref={dropdownRef}>
                    <button
                      onClick={() => {
                        if (!isDropdownOpen) {
                          window.dispatchEvent(new CustomEvent("rolefuse_close_popups", { detail: { source: "profile" } }));
                        }
                        setIsDropdownOpen(!isDropdownOpen);
                      }}
                      aria-label="Open profile menu"
                      className="relative p-1 rounded-full hover:scale-105 transition-all focus:outline-none cursor-pointer group flex items-center justify-center"
                    >
                      {/* Continuous teal circular credits range around circular avatar */}
                      <div className="relative flex items-center justify-center">
                        {(() => {
                          const maxVal = isOwner ? 100 : Math.max(1, totalFree);
                          const currentVal = isOwner ? 100 : Math.max(0, freeRemaining);
                          const ratio = isOwner ? 1 : Math.max(0, Math.min(1, currentVal / maxVal));
                          const radius = 18;
                          const circumference = 2 * Math.PI * radius;
                          const offset = circumference * (1 - ratio);

                          return (
                            <svg className="w-10 h-10 -rotate-90 pointer-events-none select-none" viewBox="0 0 44 44">
                              <circle
                                cx="22"
                                cy="22"
                                r={radius}
                                fill="none"
                                stroke="#e2e8f0"
                                strokeWidth="2.5"
                              />
                              <circle
                                cx="22"
                                cy="22"
                                r={radius}
                                fill="none"
                                stroke="#087F6E"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                                strokeDasharray={circumference}
                                strokeDashoffset={offset}
                                className="transition-all duration-500 ease-out"
                              />
                            </svg>
                          );
                        })()}

                        {/* Centered Avatar Circle with Google Profile Picture */}
                        <div className="absolute inset-0 m-auto h-7 w-7 rounded-full bg-emerald-50 border border-[#087F6E]/30 flex items-center justify-center text-[#087F6E] font-black text-xs shadow-xs select-none overflow-hidden">
                          {userAvatarUrl ? (
                            <img
                              src={userAvatarUrl}
                              alt={user.email || "Profile"}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover rounded-full"
                              onError={(e) => {
                                (e.currentTarget as HTMLElement).style.display = "none";
                              }}
                            />
                          ) : (
                            <span>{user.email ? user.email.charAt(0).toUpperCase() : "U"}</span>
                          )}
                        </div>
                      </div>
                    </button>

                    {/* PROFILE DROPDOWN MENU */}
                    {isDropdownOpen && (
                      <div className="absolute right-0 mt-2 w-[245px] sm:w-[280px] max-w-[calc(100vw-1.5rem)] bg-white text-slate-800 border border-slate-200 rounded-2xl shadow-xl p-2.5 sm:p-3 space-y-2 sm:space-y-2.5 select-none animate-in fade-in slide-in-from-top-2 duration-150 z-50 max-h-[82vh] overflow-y-auto">
                        {/* 1. User Header with Google Profile Picture */}
                        <div className="flex items-center justify-between pb-1.5 sm:pb-2 border-b border-slate-100">
                          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                            <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-full bg-emerald-50 border-2 border-[#087F6E] ring-2 ring-[#087F6E]/25 flex items-center justify-center text-[#087F6E] font-black text-xs shrink-0 overflow-hidden">
                              {userAvatarUrl ? (
                                <img
                                  src={userAvatarUrl}
                                  alt="Google Profile"
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover rounded-full"
                                  onError={(e) => {
                                    (e.currentTarget as HTMLElement).style.display = "none";
                                  }}
                                />
                              ) : (
                                <span>{user.email ? user.email.charAt(0).toUpperCase() : "U"}</span>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold text-slate-900 truncate max-w-full">
                                {user.user_metadata?.full_name ||
                                  (user.email ? user.email.split("@")[0] : "User")}
                              </div>
                              <div className="text-[10px] text-slate-500 font-semibold truncate flex items-center gap-1 mt-0.5">
                                <span>{planLabel}</span>
                                {isOwner && (
                                  <span className="bg-amber-100 text-amber-800 text-[8px] font-black uppercase px-1 py-0.2 rounded border border-amber-200">
                                    Owner
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Owner Admin Portal Shortcut */}
                        {isOwner && (
                          <Link
                            href="/dashboard/admin"
                            onClick={() => setIsDropdownOpen(false)}
                            className="flex items-center gap-2 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-bold text-amber-900 bg-amber-50 hover:bg-amber-100/90 border border-amber-200 transition-colors"
                          >
                            <ShieldCheck className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                            <span>Admin Portal</span>
                          </Link>
                        )}

                        {/* 2. Credits Box */}
                        <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-2 sm:p-2.5 space-y-1.5 sm:space-y-2">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1 text-[11px] sm:text-xs font-bold text-slate-800">
                              <span>Credits</span>
                              <HelpCircle className="h-3 w-3 text-slate-400" />
                            </div>
                            <Link
                              href="/dashboard/billing"
                              onClick={() => setIsDropdownOpen(false)}
                              className="text-[11px] sm:text-xs font-black text-[#087F6E] hover:text-[#065F53] flex items-center gap-0.5 transition-colors"
                            >
                              <span>{creditsDisplay}</span>
                            </Link>
                          </div>

                          {/* Progress dots: 20 dots for 20-credit Pro users, 90 dots for 90-credit Pro Max users */}
                          {(() => {
                            const dotCount = isOwner ? 20 : isProMax ? 60 : isPremium ? 20 : 2;
                            const filledCount = isOwner ? dotCount : Math.min(dotCount, Math.max(0, freeRemaining));
                            return (
                              <div className={`flex items-center ${isProMax ? "gap-[1px]" : "gap-1"} w-full overflow-hidden py-0.5`}>
                                {Array.from({ length: dotCount }).map((_, i) => {
                                  const isActive = i < filledCount;
                                  return (
                                    <span
                                      key={i}
                                      className={`${isProMax ? "h-1" : "h-1.5"} flex-1 rounded-full transition-all ${
                                        isActive
                                          ? "bg-[#087F6E] shadow-[0_0_2px_rgba(8,127,110,0.8)]"
                                          : "bg-slate-200"
                                      }`}
                                    />
                                  );
                                })}
                              </div>
                            );
                          })()}

                          {/* Upgrades */}
                          {!isProMax && !isOwner ? (
                            <div className="space-y-1 sm:space-y-1.5 pt-1 border-t border-slate-200/80">
                              {!isPremium && (
                                <div className="flex items-center justify-between gap-1 pb-1 sm:pb-1.5 border-b border-slate-100/50">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <div className="h-4 w-4 sm:h-5 sm:w-5 rounded-full bg-emerald-100 border border-emerald-200 flex items-center justify-center shrink-0">
                                      <Sparkles className="h-2.5 w-2.5 sm:h-3 sm:w-3 text-[#087F6E]" />
                                    </div>
                                    <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                                      Pro (20/mo)
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setIsDropdownOpen(false);
                                      useUpgradeModalStore.getState().openModal({
                                        badge: "PRO",
                                        title: "Upgrade to Premium Pro",
                                        description:
                                          "Get 20 AI resume optimizations/month, unlimited PDF & DOCX downloads, and priority features.",
                                      });
                                    }}
                                    className="bg-[#087F6E] hover:bg-[#065F53] text-white text-[9px] sm:text-[10px] font-black px-2 sm:px-2.5 py-0.5 rounded-full shadow-xs transition-all cursor-pointer shrink-0"
                                  >
                                    Get
                                  </button>
                                </div>
                              )}

                              <div className="flex items-center justify-between gap-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <div className="h-4 w-4 sm:h-5 sm:w-5 rounded-full bg-teal-100 border border-teal-200 flex items-center justify-center shrink-0">
                                    <Zap className="h-2.5 w-2.5 sm:h-3 sm:w-3 text-[#087F6E]" />
                                  </div>
                                  <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                                    Pro Max (60/mo)
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsDropdownOpen(false);
                                    useUpgradeModalStore.getState().openModal({
                                      badge: "PRO MAX",
                                      title: "Upgrade to Pro Max",
                                      description:
                                        "Unlock 60 AI optimizations every month, priority ATS scoring, and high-performance resume analysis.",
                                    });
                                  }}
                                  className="bg-[#087F6E] hover:bg-[#065F53] text-white text-[9px] sm:text-[10px] font-black px-2 sm:px-2.5 py-0.5 rounded-full shadow-xs transition-all cursor-pointer shrink-0"
                                >
                                  Get
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 pt-1 border-t border-slate-200/80 text-[10px] sm:text-[11px] font-bold text-[#087F6E]">
                              <Zap className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-[#087F6E]" />
                              <span>Pro Max Plan Active &bull; 60 / mo</span>
                            </div>
                          )}
                        </div>

                        {/* 3. Navigation Links List */}
                        <div className="space-y-0.5 pt-0.5">
                          <Link
                            href="/dashboard/pricing"
                            onClick={() => setIsDropdownOpen(false)}
                            className="flex items-center gap-2 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100/70 transition-colors"
                          >
                            <IndianRupee className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-slate-400 shrink-0" />
                            <span>Pricing Plans</span>
                          </Link>
                          <Link
                            href="/dashboard/billing"
                            onClick={() => setIsDropdownOpen(false)}
                            className="flex items-center gap-2 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100/70 transition-colors"
                          >
                            <CreditCard className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-slate-400 shrink-0" />
                            <span>Billing &amp; Usage</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              setIsDropdownOpen(false);
                              setIsReferralOpen(true);
                            }}
                            className="w-full flex items-center justify-between px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100/70 transition-colors text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <Gift className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-slate-400 shrink-0" />
                              <span>Refer a Friend</span>
                            </div>
                            <span className="bg-emerald-50 border border-emerald-200 text-[#087F6E] text-[8px] font-black uppercase px-1.5 py-0.5 rounded-full">
                              +1
                            </span>
                          </button>
                        </div>

                        {/* Divider */}
                        <div className="border-t border-slate-100" />

                        {/* 4. Secondary actions */}
                        <div className="space-y-0.5">
                          {/* Help & Support (opens Help Center widget) */}
                          <button
                            type="button"
                            onClick={() => {
                              setIsDropdownOpen(false);
                              window.dispatchEvent(
                                new CustomEvent("open-support-chatbot", {
                                  detail: { mode: "help-center" },
                                })
                              );
                            }}
                            className="w-full flex items-center gap-2 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100/70 transition-colors text-left cursor-pointer"
                          >
                            <HelpCircle className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-slate-400 shrink-0" />
                            <span>Help &amp; Support</span>
                          </button>
                          <button
                            onClick={() => {
                              setIsDropdownOpen(false);
                              setIsFeedbackOpen(true);
                            }}
                            className="w-full flex items-center gap-2 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100/70 transition-colors text-left cursor-pointer"
                          >
                            <MessageSquare className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-slate-400 shrink-0" />
                            <span>Feedback</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIsDropdownOpen(false);
                              setIsDataPreferencesOpen(true);
                            }}
                            className="w-full flex items-center gap-2 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100/70 transition-colors text-left cursor-pointer"
                          >
                            <Lock className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-slate-400 shrink-0" />
                            <span>Data Preferences</span>
                          </button>
                        </div>

                        {/* Divider */}
                        <div className="border-t border-slate-100" />

                        {/* 5. Sign Out */}
                        <button
                          onClick={handleSignOut}
                          className="w-full flex items-center gap-2 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 transition-colors text-left cursor-pointer"
                        >
                          <LogOut className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-rose-500 shrink-0" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                /* Logged-Out Public Auth Buttons in Teal, Black & White */
                <div className="flex items-center gap-2 sm:gap-3 select-none">
                  <div className="hidden sm:flex items-center gap-4">
                    <Link
                      href="/auth/login"
                      className="text-[14px] font-medium text-[#111827] hover:text-[#087F6E] transition-colors px-2 py-1.5"
                    >
                      Sign In
                    </Link>
                    <Link href="/auth/signup">
                      <button className="bg-[#087F6E] hover:bg-[#065F53] text-white text-[14px] font-semibold px-4.5 py-2 rounded-md transition-all shadow-xs hover:shadow cursor-pointer">
                        Get Started Free
                      </button>
                    </Link>
                  </div>

                  {/* Mobile hamburger menu toggle */}
                  <div className="flex sm:hidden items-center gap-2">
                    <Link href="/auth/signup">
                      <button className="bg-[#087F6E] hover:bg-[#065F53] text-white text-xs font-semibold px-3 py-1.5 rounded-lg shadow-xs">
                        Get Started
                      </button>
                    </Link>
                    <button
                      type="button"
                      onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                      aria-label="Toggle navigation"
                      className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Mobile Drawer Menu */}
      {isMobileMenuOpen && (
        <div className="sm:hidden border-t border-[#DCE7E9] bg-white px-5 py-4 space-y-3 animate-in fade-in duration-150 select-none">
          {/* Plan & Credits Status Box in Mobile Menu */}
          {user && !isOwner && !isProMax && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/90 space-y-2 mb-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600">{planLabel}</span>
                <span className={`font-bold ${freeRemaining <= 0 ? "text-amber-600" : "text-[#087F6E]"}`}>
                  {creditsDisplay}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  handleNavbarUpgradeClick();
                }}
                className={`w-full py-2 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer ${
                  freeRemaining <= 0
                    ? "bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white animate-pulse"
                    : "bg-[#087F6E] hover:bg-[#065F53] text-white"
                }`}
              >
                <Zap className="h-3.5 w-3.5 fill-current" />
                <span>
                  {freeRemaining <= 0
                    ? isPremium
                      ? "0 Credits • Upgrade Pro Max"
                      : "0 Credits • Upgrade Now"
                    : isPremium
                    ? "Upgrade to Pro Max"
                    : "Upgrade to Pro"}
                </span>
              </button>
            </div>
          )}

          <div className="font-bold text-xs uppercase tracking-wider text-slate-400 pb-1">
            Navigation
          </div>
          <Link
            href="/products"
            onClick={() => setIsMobileMenuOpen(false)}
            className="flex items-center gap-2.5 text-sm font-semibold text-[#111827] hover:text-[#087F6E] py-1.5"
          >
            <Sparkles className="h-4 w-4 text-[#087F6E]" />
            <span>Products</span>
          </Link>
          <Link
            href="/ats-resume"
            onClick={() => setIsMobileMenuOpen(false)}
            className="flex items-center gap-2.5 text-sm font-semibold text-[#111827] hover:text-[#087F6E] py-1.5"
          >
            <ShieldCheck className="h-4 w-4 text-[#087F6E]" />
            <span>ATS Resume</span>
          </Link>
          <Link
            href={user ? "/dashboard/pricing" : "/pricing"}
            onClick={() => setIsMobileMenuOpen(false)}
            className="flex items-center gap-2.5 text-sm font-semibold text-[#111827] hover:text-[#087F6E] py-1.5"
          >
            <IndianRupee className="h-4 w-4 text-[#087F6E]" />
            <span>Pricing</span>
            {isDec25OfferLive && (
              <span className="inline-flex items-center px-1.5 py-[1px] rounded-[4px] bg-[#FF1E6E] text-white text-[9px] font-black uppercase tracking-tight -skew-x-6 leading-tight">
                99% OFF
              </span>
            )}
          </Link>
          <Link
            href="/resources"
            onClick={() => setIsMobileMenuOpen(false)}
            className="flex items-center gap-2.5 text-sm font-semibold text-[#111827] hover:text-[#087F6E] py-1.5"
          >
            <BookOpen className="h-4 w-4 text-[#087F6E]" />
            <span>Resources</span>
          </Link>

          {user && (
            <>
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  setIsFeedbackOpen(true);
                }}
                className="flex items-center gap-2.5 text-sm font-semibold text-[#111827] hover:text-[#087F6E] py-1.5 w-full text-left cursor-pointer"
              >
                <MessageSquare className="h-4 w-4 text-[#087F6E]" />
                <span>Share Feedback</span>
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                className="flex items-center gap-2.5 text-sm font-semibold text-rose-600 hover:text-rose-700 py-2 w-full text-left cursor-pointer border-t border-slate-100 pt-2.5 mt-1"
              >
                <LogOut className="h-4 w-4 text-rose-500" />
                <span>Sign Out</span>
              </button>
            </>
          )}

          {!user && (
            <div className="border-t border-[#E2E8F0] pt-3 flex flex-col gap-2">
              <Link
                href="/auth/login"
                onClick={() => setIsMobileMenuOpen(false)}
                className="w-full text-center py-2.5 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#111827] hover:bg-slate-50 transition-colors"
              >
                Sign In
              </Link>
              <Link
                href="/auth/signup"
                onClick={() => setIsMobileMenuOpen(false)}
                className="w-full text-center py-2.5 rounded-xl bg-[#087F6E] hover:bg-[#065F53] text-sm font-semibold text-white shadow-xs transition-colors"
              >
                Get Started Free
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Mobile Floating Capsule Navigation Bar (Frosted Glassmorphic Capsule matching reference dock) */}
      {user && !hideNav && (
        <div className="sm:hidden fixed bottom-[max(12px,env(safe-area-inset-bottom))] left-0 right-0 z-[100] flex justify-center pointer-events-none px-3">
          <nav
            aria-label="Mobile Navigation"
            style={{ WebkitBackdropFilter: "blur(20px)", backdropFilter: "blur(20px)" }}
            className="pointer-events-auto w-full max-w-[280px] bg-white/55 backdrop-blur-2xl border border-white/80 rounded-full px-1.5 py-1.5 flex items-center justify-around shadow-[0_10px_32px_rgba(0,0,0,0.09),0_1px_2px_rgba(255,255,255,0.9)_inset] ring-1 ring-black/[0.04]"
          >
            {/* 1. Optimize Tab */}
            <Link
              href="/dashboard"
              onClick={() => {
                if (typeof window !== "undefined") {
                  window.dispatchEvent(new CustomEvent("open-optimize-editor"));
                }
              }}
              className="flex-1 flex flex-col items-center justify-center py-0.5 transition-all group"
            >
              <div
                style={{ WebkitBackdropFilter: "blur(12px)", backdropFilter: "blur(12px)" }}
                className={`h-[35px] w-[35px] rounded-full flex items-center justify-center transition-all duration-200 ${
                  pathname === "/dashboard" || pathname === "/"
                    ? "bg-gradient-to-tr from-[#087F6E] to-[#14B8A6] text-white shadow-md shadow-[#087F6E]/35 ring-2 ring-white/80 scale-105"
                    : "bg-white/50 text-slate-600 border border-white/70 shadow-xs group-hover:bg-white/80 group-hover:text-slate-800"
                }`}
              >
                <GeminiIcon className="h-4 w-4" />
              </div>
              <span
                className={`text-[9px] mt-0.5 font-bold tracking-tight transition-colors ${
                  pathname === "/dashboard" || pathname === "/" ? "text-[#087F6E]" : "text-slate-500 group-hover:text-slate-700"
                }`}
              >
                Optimize
              </span>
            </Link>

            {/* 2. Resumes Tab */}
            <Link
              href="/dashboard/resumes"
              className="flex-1 flex flex-col items-center justify-center py-0.5 transition-all group"
            >
              <div
                style={{ WebkitBackdropFilter: "blur(12px)", backdropFilter: "blur(12px)" }}
                className={`h-[35px] w-[35px] rounded-full flex items-center justify-center transition-all duration-200 ${
                  pathname === "/dashboard/resumes"
                    ? "bg-gradient-to-tr from-[#087F6E] to-[#14B8A6] text-white shadow-md shadow-[#087F6E]/35 ring-2 ring-white/80 scale-105"
                    : "bg-white/50 text-slate-600 border border-white/70 shadow-xs group-hover:bg-white/80 group-hover:text-slate-800"
                }`}
              >
                <FileText className="h-4 w-4" />
              </div>
              <span
                className={`text-[9px] mt-0.5 font-bold tracking-tight transition-colors ${
                  pathname === "/dashboard/resumes" ? "text-[#087F6E]" : "text-slate-500 group-hover:text-slate-700"
                }`}
              >
                Resumes
              </span>
            </Link>

            {/* 3. Job Tracker Tab */}
            <Link
              href="/dashboard/job-tracker"
              className="flex-1 flex flex-col items-center justify-center py-0.5 transition-all group"
            >
              <div
                style={{ WebkitBackdropFilter: "blur(12px)", backdropFilter: "blur(12px)" }}
                className={`h-[35px] w-[35px] rounded-full flex items-center justify-center transition-all duration-200 ${
                  pathname === "/dashboard/job-tracker"
                    ? "bg-gradient-to-tr from-[#087F6E] to-[#14B8A6] text-white shadow-md shadow-[#087F6E]/35 ring-2 ring-white/80 scale-105"
                    : "bg-white/50 text-slate-600 border border-white/70 shadow-xs group-hover:bg-white/80 group-hover:text-slate-800"
                }`}
              >
                <BriefcaseBusiness className="h-4 w-4" strokeWidth={1.75} />
              </div>
              <span
                className={`text-[9px] mt-0.5 font-bold tracking-tight transition-colors ${
                  pathname === "/dashboard/job-tracker" ? "text-[#087F6E]" : "text-slate-500 group-hover:text-slate-700"
                }`}
              >
                Tracker
              </span>
            </Link>

            {/* 4. History Tab */}
            <Link
              href="/dashboard/history"
              className="flex-1 flex flex-col items-center justify-center py-0.5 transition-all group"
            >
              <div
                style={{ WebkitBackdropFilter: "blur(12px)", backdropFilter: "blur(12px)" }}
                className={`h-[35px] w-[35px] rounded-full flex items-center justify-center transition-all duration-200 ${
                  pathname === "/dashboard/history"
                    ? "bg-gradient-to-tr from-[#087F6E] to-[#14B8A6] text-white shadow-md shadow-[#087F6E]/35 ring-2 ring-white/80 scale-105"
                    : "bg-white/50 text-slate-600 border border-white/70 shadow-xs group-hover:bg-white/80 group-hover:text-slate-800"
                }`}
              >
                <History className="h-4 w-4" />
              </div>
              <span
                className={`text-[9px] mt-0.5 font-bold tracking-tight transition-colors ${
                  pathname === "/dashboard/history" ? "text-[#087F6E]" : "text-slate-500 group-hover:text-slate-700"
                }`}
              >
                History
              </span>
            </Link>
          </nav>
        </div>
      )}


      {/* Persistent Help Center & Support Launcher */}
      {user && !hideNav && <SupportChatbot />}
      <FeedbackToast isOpen={isFeedbackOpen} onClose={() => setIsFeedbackOpen(false)} userEmail={user?.email} />
      <ReferralModal isOpen={isReferralOpen} onClose={() => setIsReferralOpen(false)} />
      <DemoVideoModal isOpen={isDemoModalOpen} onClose={() => setIsDemoModalOpen(false)} />
      <DataPreferencesModal isOpen={isDataPreferencesOpen} onClose={() => setIsDataPreferencesOpen(false)} />
      {user && <UpgradePaywallModal />}
      <MonthlyNotificationModal credits={credits} userEmail={user?.email} />
    </>
  );
}
