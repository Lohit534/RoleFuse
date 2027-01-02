"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/client";
import { useResumeStore } from "@/store/useResumeStore";
import { CreditInfo } from "@/types";
import {
  BookOpen,
  BriefcaseBusiness,
  CreditCard,
  FileCheck,
  FileText,
  Gift,
  HelpCircle,
  History,
  IndianRupee,
  Key,
  Layers,
  LayoutTemplate,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  Target,
  User as UserIcon,
  X,
  Zap,
} from "lucide-react";
import { GeminiIcon } from "@/components/icons/GeminiIcon";
import { LinkedInIcon } from "@/components/icons/LinkedInIcon";
import { ChatGPTIcon } from "@/components/icons/ChatGPTIcon";
import Logo from "@/components/Logo";
import { LogoShimmerLoader } from "@/components/SkeletonShimmer";
import SiteMessageBanner from "@/components/SiteMessageBanner";
import { NotificationBell } from "@/components/NotificationCenter";
import FeedbackToast from "@/components/FeedbackToast";
import { ReferralModal } from "@/components/ReferralModal";
import { DemoVideoModal } from "@/components/DemoVideoModal";
import { DataPreferencesModal } from "@/components/DataPreferencesModal";
import UpgradePaywallModal from "@/components/UpgradePaywallModal";
import { useUpgradeModalStore } from "@/store/useUpgradeModalStore";

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "ATS Optimizer",
  "/dashboard/ats-checker": "ATS Checker",
  "/dashboard/resumes": "My Resumes",
  "/dashboard/job-tracker": "Job Tracker",
  "/dashboard/apply-profile": "AI Apply Profile",
  "/dashboard/settings": "Settings",
  "/dashboard/history": "Optimization History",
  "/dashboard/pricing": "Pricing & Plans",
  "/dashboard/billing": "Billing & Invoices",
  "/dashboard/cover-letter": "Cover Letter Studio",
  "/dashboard/linkedin-optimizer": "LinkedIn Optimizer",
  "/dashboard/mock-interview": "AI Interview Coach",
  "/dashboard/admin": "Admin Portal",
  "/products": "All Products",
  "/ats-resume": "ATS Templates",
  "/resources": "Resources Hub",
  "/resources/chatgpt-resume": "ChatGPT Resume",
  "/pricing": "Pricing & Plans",
};

let shellPlanReadyOnce = false;

const SHELL_BOOT_KEY = "rolefuse_shell_booted";
const SHELL_CREDITS_KEY = "rolefuse_shell_credits";

function readShellBooted(): boolean {
  if (shellPlanReadyOnce) return true;
  if (typeof window === "undefined") return false;
  try {
    return sessionStorage.getItem(SHELL_BOOT_KEY) === "1";
  } catch {
    return false;
  }
}

function readCachedShellCredits(): CreditInfo | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(SHELL_CREDITS_KEY);
    return raw ? (JSON.parse(raw) as CreditInfo) : null;
  } catch {
    return null;
  }
}

function markShellBooted(data?: CreditInfo | null) {
  shellPlanReadyOnce = true;
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(SHELL_BOOT_KEY, "1");
    if (data) sessionStorage.setItem(SHELL_CREDITS_KEY, JSON.stringify(data));
  } catch {}
}

function readCachedAuthUser(): User | null {
  if (typeof window === "undefined") return null;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith("sb-") && key.endsWith("-auth-token")) {
        const raw = localStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.user) return parsed.user as User;
        }
      }
    }
  } catch {}
  return null;
}

export default function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [profilePercent, setProfilePercent] = useState<number | null>(null);
  const [planReady, setPlanReady] = useState(() => readShellBooted());
  const [isReferralOpen, setIsReferralOpen] = useState(false);
  const [isDemoModalOpen, setIsDemoModalOpen] = useState(false);
  const [isDataPreferencesOpen, setIsDataPreferencesOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [user, setUser] = useState<User | null>(() => readCachedAuthUser());

  const [credits, setCredits] = useState<CreditInfo | null>(() => readCachedShellCredits());

  useEffect(() => {
    setMobileDrawerOpen(false);
    setIsDropdownOpen(false);
  }, [pathname]);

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
    } catch { }

    async function getSessionUser() {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (sessionData?.session?.user) setUser(sessionData.session.user);
        const { data } = await supabase.auth.getUser();
        if (data?.user) setUser(data.user);
        if (!sessionData?.session?.user && !data?.user) {
          shellPlanReadyOnce = true;
          setPlanReady(true);
        }
      } catch {
        shellPlanReadyOnce = true;
        setPlanReady(true);
      }
    }
    getSessionUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event: any, session: any) => {
      setUser(session?.user || null);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    const fetchCredits = async () => {
      try {
        const res = await fetch("/api/credits", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setCredits(data);
          markShellBooted(data);
        }
      } catch {
      } finally {
        markShellBooted();
        setPlanReady(true);
      }
    };
    fetchCredits();
    const safetyTimer = setTimeout(() => {
      markShellBooted();
      setPlanReady(true);
    }, 1200);
    fetch("/api/apply/profile", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (typeof d?.completion?.percent === "number") {
          setProfilePercent(d.completion.percent);
        }
      })
      .catch(() => {});
    const handleProfileUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (typeof detail?.percent === "number") {
        setProfilePercent(detail.percent);
      } else {
        fetch("/api/apply/profile", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (typeof d?.completion?.percent === "number") {
              setProfilePercent(d.completion.percent);
            }
          })
          .catch(() => {});
      }
    };
    window.addEventListener("rolefuse_credits_updated", fetchCredits);
    window.addEventListener("rolefuse_profile_updated", handleProfileUpdated);
    return () => {
      clearTimeout(safetyTimer);
      window.removeEventListener("rolefuse_credits_updated", fetchCredits);
      window.removeEventListener("rolefuse_profile_updated", handleProfileUpdated);
    };
  }, [user, pathname]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const handleOpenDemo = () => setIsDemoModalOpen(true);
    const handleOpenDataPref = () => setIsDataPreferencesOpen(true);
    const handleOpenFeedback = () => {
      window.dispatchEvent(new CustomEvent("rolefuse_close_popups", { detail: { source: "feedback" } }));
      setIsFeedbackOpen(true);
    };
    const handleClosePopups = (e: any) => {
      if (e.detail?.source !== "profile") {
        setIsDropdownOpen(false);
      }
      if (e.detail?.source !== "feedback") {
        setIsFeedbackOpen(false);
      }
    };
    window.addEventListener("open-demo-video", handleOpenDemo);
    window.addEventListener("open-data-preferences", handleOpenDataPref);
    window.addEventListener("open-feedback-toast", handleOpenFeedback);
    window.addEventListener("rolefuse_close_popups", handleClosePopups);
    return () => {
      window.removeEventListener("open-demo-video", handleOpenDemo);
      window.removeEventListener("open-data-preferences", handleOpenDataPref);
      window.removeEventListener("open-feedback-toast", handleOpenFeedback);
      window.removeEventListener("rolefuse_close_popups", handleClosePopups);
    };
  }, []);

  // If unauthenticated (e.g. /pricing or loading), render children directly with public Navbar
  if (!user) {
    return <>{children}</>;
  }

  const isOwner = credits?.isOwner;
  const isProMax = !isOwner && credits?.planId === "promax";
  const isPremium =
    !isOwner &&
    !isProMax &&
    (credits?.planId === "premium" || credits?.isFirst50 || (credits?.paidCredits ?? 0) > 0);
  const totalFree = isOwner ? 9999 : isProMax ? 60 : isPremium ? 20 : 2;
  const freeRemaining = isOwner ? 9999 : Math.min(totalFree, credits?.freeRemaining ?? totalFree);
  const planLabel = isOwner
    ? "Owner Unlimited"
    : isProMax
      ? "Pro Max"
      : isPremium
        ? "Premium Pro"
        : "Free Career Tier";
  const creditsDisplay = isOwner ? "Unlimited" : `${freeRemaining} left`;
  const userAvatarUrl =
    user?.user_metadata?.avatar_url || user?.user_metadata?.picture || null;

  const handleSignOut = () => {
    shellPlanReadyOnce = false;
    if (typeof window !== "undefined") {
      try {
        sessionStorage.clear();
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
        useResumeStore.getState().setResumeText("");
        useResumeStore.getState().setJobDescription("");
        document.cookie.split(";").forEach((cookie) => {
          const eqPos = cookie.indexOf("=");
          const name = eqPos > -1 ? cookie.substr(0, eqPos).trim() : cookie.trim();
          if (name.startsWith("sb-")) {
            document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;`;
          }
        });
      } catch { }
      try {
        void supabase.auth.signOut();
      } catch { }
      window.location.replace("/");
    }
  };

  const handleUpgradeClick = () => {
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

  const atsToolsLinks: Array<{
    label: string;
    href: string;
    icon: any;
  }> = [
      { label: "ATS Optimizer", href: "/dashboard", icon: GeminiIcon },
      { label: "My Resumes", href: "/dashboard/resumes", icon: LayoutTemplate },
      { label: "ATS Checker", href: "/dashboard/ats-checker", icon: Search },
      { label: "Job Tracker", href: "/dashboard/job-tracker", icon: BriefcaseBusiness },
      { label: "AI Apply Profile", href: "/dashboard/apply-profile", icon: FileCheck },
      { label: "Scan History", href: "/dashboard/history", icon: History },
    ];

  const careerSuiteLinks: Array<{
    label: string;
    href: string;
    icon: any;
    minTier: "pro" | "promax";
    modalTitle: string;
    modalDesc: string;
  }> = [
      {
        label: "Cover Letter Studio",
        href: "/dashboard/cover-letter",
        icon: FileText,
        minTier: "pro",
        modalTitle: "Unlock Cover Letter Studio",
        modalDesc:
          "Cover Letter AI Studio (5 / month) is included in Premium Pro and Pro Max. Upgrade to generate tailored cover letters for every job description.",
      },
      {
        label: "LinkedIn Optimizer",
        href: "/dashboard/linkedin-optimizer",
        icon: LinkedInIcon,
        minTier: "promax",
        modalTitle: "Unlock LinkedIn Profile Optimizer",
        modalDesc:
          "LinkedIn Profile Optimizer is available for Pro Max members. Upgrade to Pro Max to optimize your headline, bio, and recruiter search rankings.",
      },
      {
        label: "AI Coach",
        href: "/dashboard/mock-interview",
        icon: Target,
        minTier: "promax",
        modalTitle: "Unlock AI Interview Coach",
        modalDesc:
          "AI Interview Coach is available for Pro Max members. Upgrade to Pro Max to practice role-specific technical and behavioral interviews.",
      },
    ];

  const resourcesLinks = [
    { label: "All Products", href: "/products", icon: Layers },
    { label: "ATS Templates", href: "/ats-resume", icon: FileCheck },
    { label: "Resources Hub", href: "/resources", icon: BookOpen },
    { label: "ChatGPT Resume", href: "/resources/chatgpt-resume", icon: ChatGPTIcon },
  ];

  const pageTitle = PAGE_TITLES[pathname] || "Dashboard";

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-[#FAFAFA] select-none">
      {/* Top Logo (no horizontal divider cutting across sidebar) */}
      <div className="h-14 px-4 flex items-center justify-between shrink-0">
        <Link href="/dashboard" className="flex items-center min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded-lg">
          <Logo compact={sidebarCollapsed && !isMobile} />
        </Link>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            aria-label="Close navigation menu"
            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5" aria-label="Sidebar Navigation">
        {/* ATS Tools */}
        <div className="space-y-0.5">
          {(!sidebarCollapsed || isMobile) && (
            <div className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-400">
              ATS Tools
            </div>
          )}
          {atsToolsLinks.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => {
                  if (item.href === "/dashboard" && typeof window !== "undefined") {
                    window.dispatchEvent(new CustomEvent("rolefuse_reset_dashboard"));
                  }
                }}
                title={sidebarCollapsed && !isMobile ? item.label : undefined}
                className={`h-9 px-2.5 rounded-lg flex items-center gap-3 text-[13.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${active
                  ? "bg-teal-50 text-teal-700 font-semibold"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-800 font-medium"
                  }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? "text-teal-600" : "text-slate-500"
                    }`}
                  strokeWidth={1.75}
                />
                {(!sidebarCollapsed || isMobile) && (
                  <span className="flex items-center justify-between gap-2 flex-1 min-w-0">
                    <span className="truncate">{item.label}</span>
                    {item.href === "/dashboard/apply-profile" && (
                      <span className="inline-flex items-center whitespace-nowrap text-[11px] font-medium leading-none px-2 py-1 rounded-[6px] bg-amber-50 text-amber-700 border border-amber-200/80 shrink-0">
                        New
                      </span>
                    )}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        {/* Career Suite (Cover Letter unlocked on Pro 5/mo; LinkedIn & AI Coach locked to MAX) */}
        <div className="space-y-0.5">
          {(!sidebarCollapsed || isMobile) && (
            <div className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-400">
              Career Suite
            </div>
          )}
          {careerSuiteLinks.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            const isLocked =
              item.minTier === "promax"
                ? !isOwner && !isProMax
                : !isOwner && !isProMax && !isPremium;
            const badgeText = item.minTier === "promax" ? "MAX" : "PRO";

            if (isLocked) {
              return (
                <button
                  key={item.href}
                  type="button"
                  disabled
                  aria-disabled="true"
                  title={
                    sidebarCollapsed && !isMobile
                      ? `${item.label} (${badgeText} required)`
                      : `${badgeText} plan required`
                  }
                  className="w-full h-9 px-2.5 rounded-lg flex items-center justify-between gap-2 text-[13.5px] text-slate-400 font-medium cursor-not-allowed opacity-60 select-none text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className="h-4 w-4 shrink-0 text-slate-400" />
                    {(!sidebarCollapsed || isMobile) && (
                      <span className="truncate">{item.label}</span>
                    )}
                  </div>
                  {(!sidebarCollapsed || isMobile) && (
                    <span className="text-[10px] font-semibold text-slate-500 tracking-wider uppercase shrink-0">
                      {badgeText}
                    </span>
                  )}
                </button>
              );
            }
            return (
              <Link
                key={item.href}
                href={item.href}
                title={sidebarCollapsed && !isMobile ? item.label : undefined}
                className={`h-9 px-2.5 rounded-lg flex items-center justify-between gap-2 text-[13.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${active
                  ? "bg-teal-50 text-teal-700 font-semibold"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-800 font-medium"
                  }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${active ? "text-teal-600" : "text-slate-500"
                      }`}
                  />
                  {(!sidebarCollapsed || isMobile) && (
                    <span className="truncate">{item.label}</span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>

        {/* Products & Resources */}
        <div className="space-y-0.5">
          {(!sidebarCollapsed || isMobile) && (
            <div className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-400">
              Products &amp; Resources
            </div>
          )}
          {resourcesLinks.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={sidebarCollapsed && !isMobile ? item.label : undefined}
                className={`h-9 px-2.5 rounded-lg flex items-center gap-3 text-[13.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${active
                  ? "bg-teal-50 text-teal-700 font-semibold"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium"
                  }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? "text-teal-600" : "text-slate-500"
                    }`}
                  strokeWidth={1.75}
                />
                {(!sidebarCollapsed || isMobile) && (
                  <span className="flex items-center justify-between gap-2 flex-1 min-w-0">
                    <span className="truncate">{item.label}</span>
                    {item.href === "/dashboard/apply-profile" && (
                      <span className="inline-flex items-center whitespace-nowrap text-[11px] font-medium leading-none px-2 py-1 rounded-[6px] bg-amber-50 text-amber-700 border border-amber-200/80 shrink-0">
                        New
                      </span>
                    )}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        {/* Refer a Friend Card + Plan Summary (scrolls below nav items) */}
        {(!sidebarCollapsed || isMobile) && (
          <div className="pt-3 border-t border-slate-200/80 space-y-2.5">
            <button
              type="button"
              onClick={() => setIsReferralOpen(true)}
              className="w-full text-left rounded-xl border border-teal-200/80 bg-gradient-to-br from-teal-50/90 via-white to-slate-50 hover:border-teal-300 hover:from-teal-50 p-3 space-y-1.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            >
              <div className="h-7 w-7 rounded-full bg-white border border-teal-200 flex items-center justify-center text-teal-600">
                <Gift className="h-3.5 w-3.5" />
              </div>
              <div className="text-xs font-semibold text-slate-800">
                Refer a Friend
              </div>
              <p className="text-[11px] text-slate-600 leading-snug">
                Invite friends to RoleFuse and earn free optimization credits.
              </p>
            </button>

            <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 truncate">{planLabel}</span>
                <span className="font-mono font-medium text-slate-500 tabular-nums shrink-0">
                  {creditsDisplay}
                </span>
              </div>
              {!isProMax && !isOwner && (
                <Link
                  href="/dashboard/pricing"
                  className="w-full h-8 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 hover:border-teal-300 text-slate-900 text-xs font-semibold transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                >
                  {isPremium ? "Upgrade to Pro Max" : "Upgrade to Pro"}
                </Link>
              )}
            </div>
          </div>
        )}
      </nav>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAFB] text-slate-900">
      {!planReady && <LogoShimmerLoader fullScreen />}
      {/* Desktop Left Sidebar (256px expanded, 68px collapsed) */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-slate-200 bg-[#FAFAFA] transition-all duration-200 sticky top-0 h-screen ${sidebarCollapsed ? "w-[68px]" : "w-64"
          }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Slide-in Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-teal-950/30"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] h-full bg-[#FAFAFA] border-r border-slate-200 z-10">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col bg-[#F8FAFB]">
        {/* Top Bar 56px */}
        <header className="h-14 bg-white border-b border-slate-200/80 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {/* Mobile drawer toggle */}
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open sidebar"
              className="lg:hidden h-9 w-9 rounded-lg border border-slate-200 sm:border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            >
              <PanelLeft className="h-4 w-4" />
            </button>

            {/* Desktop collapse toggle */}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="hidden lg:flex h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            >
              <PanelLeft className="h-4 w-4" />
            </button>

            <h1 className="text-base sm:text-lg font-semibold text-slate-900 tracking-[-0.02em] truncate">
              {pageTitle}
            </h1>
          </div>

          {/* Right Actions: Outlined rounded-lg buttons (mobile shows Bell + Profile like reference) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => {
                  const next = !isFeedbackOpen;
                  if (next) {
                    window.dispatchEvent(new CustomEvent("rolefuse_close_popups", { detail: { source: "feedback" } }));
                  }
                  setIsFeedbackOpen(next);
                }}
                aria-label="Send feedback"
                className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center gap-1.5 text-xs font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
              >
                <MessageSquare className="h-4 w-4 text-slate-500" />
                <span>Feedback</span>
              </button>
              <FeedbackToast
                anchored
                isOpen={isFeedbackOpen}
                onClose={() => setIsFeedbackOpen(false)}
                userEmail={user?.email}
              />
            </div>

            <Link
              href="/dashboard/settings?tab=help"
              aria-label="Help and support"
              className="hidden sm:flex h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 items-center gap-1.5 text-xs font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            >
              <HelpCircle className="h-4 w-4 text-slate-500" />
              <span className="hidden md:inline">Help</span>
            </Link>

            <NotificationBell credits={credits} userEmail={user?.email} />

            {/* Profile Dropdown: Google Avatar & Circular Teal Credits Ring */}
            <div className="relative group" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => {
                  const next = !isDropdownOpen;
                  if (next) {
                    window.dispatchEvent(new CustomEvent("rolefuse_close_popups", { detail: { source: "profile" } }));
                  }
                  setIsDropdownOpen(next);
                }}
                title={profilePercent !== null ? `${profilePercent}%` : "Account menu"}
                aria-label="Account menu"
                className="relative p-0.5 rounded-full hover:scale-105 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 cursor-pointer flex items-center justify-center"
              >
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
                          stroke="#0D9488"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeDasharray={circumference}
                          strokeDashoffset={offset}
                          className="transition-all duration-500 ease-out"
                        />
                      </svg>
                    );
                  })()}

                  <div className="absolute inset-0 m-auto h-7 w-7 rounded-full bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 font-bold text-xs select-none overflow-hidden">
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
                    {profilePercent !== null && (
                      <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute inset-0 rounded-full bg-slate-900/80 text-white text-[9px] font-bold flex items-center justify-center">
                        {profilePercent}%
                      </span>
                    )}
                  </div>
                </div>
              </button>

              {isDropdownOpen && (
                <div className="absolute right-0 mt-2 w-[265px] sm:w-[285px] max-w-[calc(100vw-1.5rem)] bg-white text-teal-900 border border-slate-200 rounded-2xl p-3 space-y-2.5 z-50 max-h-[82vh] overflow-y-auto">
                  {/* 1. User Header with Google Profile Picture */}
                  <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200">
                    <div className="h-8 w-8 rounded-full bg-teal-50 border-2 border-teal-600 flex items-center justify-center text-teal-700 font-bold text-xs shrink-0 overflow-hidden">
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
                      <div className="text-xs font-bold text-teal-900 truncate">
                        {user.user_metadata?.full_name || user.email?.split("@")[0] || "User"}
                      </div>
                      <div className="text-[11px] text-slate-600 font-medium truncate flex items-center gap-1">
                        <span>{planLabel}</span>
                        {isOwner && (
                          <span className="bg-teal-50 text-teal-700 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border border-teal-200">
                            Owner
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 2. Credits Box (exact dots + quick upgrade rows) */}
                  <div className="bg-[#FAFAFA] border border-slate-200 rounded-xl p-2.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1 text-xs font-bold text-teal-900">
                        <span>Credits</span>
                        <HelpCircle className="h-3 w-3 text-slate-400" />
                      </div>
                      <Link
                        href="/dashboard/billing"
                        onClick={() => setIsDropdownOpen(false)}
                        className="text-xs font-bold text-teal-600 hover:text-teal-700 tabular-nums"
                      >
                        {creditsDisplay}
                      </Link>
                    </div>

                    {(() => {
                      const dotCount = isOwner ? 20 : isProMax ? 60 : isPremium ? 20 : 2;
                      const filledCount = isOwner
                        ? dotCount
                        : Math.min(dotCount, Math.max(0, freeRemaining));
                      return (
                        <div className={`flex items-center ${isProMax ? "gap-[1px]" : "gap-1"} w-full overflow-hidden py-0.5`}>
                          {Array.from({ length: dotCount }).map((_, i) => {
                            const isActiveDot = i < filledCount;
                            return (
                              <span
                                key={i}
                                className={`${isProMax ? "h-1" : "h-1.5"} flex-1 rounded-full transition-all ${isActiveDot ? "bg-teal-600" : "bg-slate-200"
                                  }`}
                              />
                            );
                          })}
                        </div>
                      );
                    })()}

                    {!isProMax && !isOwner ? (
                      <div className="space-y-1.5 pt-1.5 border-t border-slate-200">
                        {!isPremium && (
                          <div className="flex items-center justify-between gap-1 pb-1 border-b border-slate-100">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <div className="h-5 w-5 rounded-full bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
                                <GeminiIcon className="h-3 w-3 text-teal-600" />
                              </div>
                              <span className="text-[11px] font-semibold text-slate-900 truncate">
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
                              className="bg-teal-600 hover:bg-teal-700 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full transition-colors cursor-pointer shrink-0"
                            >
                              Get
                            </button>
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <div className="h-5 w-5 rounded-full bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
                              <Zap className="h-3 w-3 text-teal-600" />
                            </div>
                            <span className="text-[11px] font-semibold text-teal-900 truncate">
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
                            className="bg-teal-600 hover:bg-teal-700 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full transition-colors cursor-pointer shrink-0"
                          >
                            Get
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 pt-1 border-t border-slate-200 text-[11px] font-semibold text-teal-700">
                        <Zap className="h-3.5 w-3.5 text-teal-600" />
                        <span>Pro Max Plan Active &bull; 60 / mo</span>
                      </div>
                    )}
                  </div>

                  <Link
                    href="/dashboard/apply-profile"
                    onClick={() => setIsDropdownOpen(false)}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <UserIcon className="h-4 w-4 text-slate-500" />
                    <span>My Profile</span>
                  </Link>

                  <button
                    type="button"
                    onClick={() => {
                      setIsDropdownOpen(false);
                      setIsReferralOpen(true);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer text-left"
                  >
                    <Gift className="h-4 w-4 text-slate-500" />
                    <span>Refer &amp; Earn Credits</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsDropdownOpen(false);
                      setIsDataPreferencesOpen(true);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer text-left"
                  >
                    <Lock className="h-4 w-4 text-slate-500" />
                    <span>Data &amp; Privacy</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsDropdownOpen(false);
                      setIsFeedbackOpen(true);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer text-left"
                  >
                    <MessageSquare className="h-4 w-4 text-slate-500" />
                    <span>Send Feedback</span>
                  </button>

                  <Link
                    href="/dashboard/settings"
                    onClick={() => setIsDropdownOpen(false)}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Settings className="h-4 w-4 text-slate-500" />
                    <span>Settings</span>
                  </Link>

                  <div className="pt-1 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer text-left"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content: full-width seamless workspace */}
        <div className="flex-1 w-full pt-5 sm:pt-7 lg:pt-8 pb-10 sm:pb-14 px-4 sm:px-6 lg:px-8">
          <SiteMessageBanner className="mb-4" />
          {children}
        </div>
      </div>

      {/* Shared Modals */}
      <ReferralModal isOpen={isReferralOpen} onClose={() => setIsReferralOpen(false)} />
      <DemoVideoModal isOpen={isDemoModalOpen} onClose={() => setIsDemoModalOpen(false)} />
      <DataPreferencesModal
        isOpen={isDataPreferencesOpen}
        onClose={() => setIsDataPreferencesOpen(false)}
      />
      <UpgradePaywallModal />
    </div>
  );
}
