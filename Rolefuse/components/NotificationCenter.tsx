"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { CreditInfo, isOwnerEmail } from "@/types";
import { useUpgradeModalStore } from "@/store/useUpgradeModalStore";
import {
  Bell,
  X,
  AlertTriangle,
  Clock,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Calendar,
  Sparkles,
  Tag,
  Zap,
  Info,
} from "lucide-react";

export interface AppNotification {
  id: string;
  type: "upgrade" | "expiring" | "info" | "offer" | "update" | "alert" | "general";
  title: string;
  message: string;
  tag?: string;
  highlightNumber?: string;
  actionText?: string;
  actionHref?: string;
  actionOnClick?: () => void;
  dateStr?: string;
  isBroadcast?: boolean;
}

interface NotificationBellProps {
  credits: CreditInfo | null;
  userEmail?: string | null;
  compact?: boolean;
}

/**
 * Derives notifications based on user's current plan and expiry status.
 *
 * Rules:
 *  - Paid users expiring within 24 hours (<= 24 hrs): "Plan expiring soon, please renew/upgrade" notification.
 *  - Free users: Monthly once "Upgrade to best features" notification.
 *  - Premiere Pro (Premium Pro) users: Monthly once "Upgrade to best features (Pro Max)" notification.
 *  - Pro Max users with healthy plan: NO upgrade notifications.
 *  - Owner: NO upgrade/expiry notifications.
 */
export function getActiveNotifications(
  credits: CreditInfo | null,
  userEmail?: string | null,
  dismissedIds: string[] = []
): AppNotification[] {
  if (!credits) return [];

  const isOwner = credits.isOwner || isOwnerEmail(userEmail || undefined);
  if (isOwner) return [];

  const now = new Date();
  const currentMonthKey = `${now.getFullYear()}_${String(now.getMonth() + 1).padStart(2, "0")}`;
  const planId = (credits.planId || "free").toLowerCase();
  const isPaid = planId === "premium" || planId === "promax" || (credits.paidCredits && credits.paidCredits > 0);

  const notifications: AppNotification[] = [];

  // 1. Credit notifications based on remaining credits
  const availableCredits =
    planId === "free"
      ? (credits.freeRemaining ?? 0)
      : (credits.paidCredits ?? credits.freeRemaining ?? 0);

  // Single 1 credit remaining notification
  if (availableCredits === 1) {
    const notifId = `credit_single_1_${currentMonthKey}`;
    if (!dismissedIds.includes(notifId)) {
      notifications.push({
        id: notifId,
        type: "alert",
        title: "1 Credit Remaining — Please Upgrade",
        message: "You have only 1 optimization credit available. Upgrade your plan now to ensure uninterrupted AI resume tailoring, cover letter generation, and exports.",
        tag: "1 Credit Left",
        actionText: "Upgrade Plan",
        actionHref: "/dashboard/pricing",
        dateStr: "Action Required",
      });
    }
  }

  // All credits exhausted (0 credits remaining - none to use) notification
  if (availableCredits <= 0) {
    const notifId = `credit_exhausted_none_${currentMonthKey}`;
    if (!dismissedIds.includes(notifId)) {
      notifications.push({
        id: notifId,
        type: "alert",
        title: "All Credits Used — None Remaining (Please Upgrade)",
        message: "You have 0 credits remaining (none to use). All optimization credits for your current cycle have been used up. Please upgrade your plan to continue using AI resume optimizations, cover letters, and roadmaps.",
        tag: "None Available",
        actionText: "Upgrade Now",
        actionHref: "/dashboard/pricing",
        dateStr: "Exhausted",
      });
    }
  }

  // Check 24-hour expiration for paid plans
  if (isPaid && credits.expiresAt) {
    const expiry = new Date(credits.expiresAt);
    const diffMs = expiry.getTime() - now.getTime();

    // Trigger notification before 24 hours (diffMs > 0 && diffMs <= 24 * 60 * 60 * 1000)
    if (diffMs > 0 && diffMs <= 24 * 60 * 60 * 1000) {
      const diffHours = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60)));
      const notifId = `expiring_24h_${planId}_${expiry.toISOString().slice(0, 10)}`;
      if (!dismissedIds.includes(notifId)) {
        const planTitle = planId === "promax" ? "Pro Max" : "Premium Pro";
        const formattedDate = expiry.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          year: "numeric",
        });
        notifications.push({
          id: notifId,
          type: "expiring",
          title: `${planTitle} Plan Expiring in ${diffHours <= 1 ? "1 Hour" : `${diffHours} Hours`}`,
          message: `Your ${planTitle} subscription expires within 24 hours (${diffHours <= 1 ? "in less than an hour" : `in ${diffHours} hours`} on ${formattedDate}). Renew or upgrade now to keep your ATS optimizations and downloads active.`,
          actionText: "Renew Plan",
          actionHref: "/dashboard/pricing",
          dateStr: "Expiring Today",
        });
      }
    }
  }

  // Monthly upgrade notification for Premiere Pro users
  if (planId === "premium") {
    const notifId = `premium_upgrade_promax_${currentMonthKey}`;
    if (!dismissedIds.includes(notifId)) {
      notifications.push({
        id: notifId,
        type: "upgrade",
        title: "Upgrade to Best Features (Pro Max)",
        message: "Unlock RoleFuse's best features! Upgrade to Pro Max for unlimited AI resume optimizations, highest ATS score accuracy, and priority exports.",
        actionText: "Upgrade to Best Features",
        actionHref: "/dashboard/pricing",
        dateStr: "Monthly Highlight",
      });
    }
  }

  // Monthly upgrade notification for Free plan users
  if (!isPaid) {
    const notifId = `free_upgrade_${currentMonthKey}`;
    if (!dismissedIds.includes(notifId)) {
      notifications.push({
        id: notifId,
        type: "upgrade",
        title: "Upgrade to Best Features",
        message: "Unlock 20 monthly AI optimizations, full PDF & DOCX downloads, AI cover letters, and career roadmaps.",
        actionText: "Upgrade to Best Features",
        actionHref: "/dashboard/pricing",
        dateStr: "Monthly Highlight",
      });
    }
  }

  return notifications;
}

export function hasUnreadNotifications(credits: CreditInfo | null, userEmail?: string | null): boolean {
  let dismissedIds: string[] = [];
  try {
    const stored =
      typeof window !== "undefined"
        ? localStorage.getItem("rolefuse_dismissed_notifications") ||
          localStorage.getItem("fastHire_dismissed_notifications")
        : null;
    if (stored) dismissedIds = JSON.parse(stored);
  } catch {
    // Ignore
  }

  // Check cached broadcasts count
  let unreadBroadcastCount = 0;
  try {
    const cachedBc =
      typeof window !== "undefined"
        ? localStorage.getItem("rolefuse_cached_broadcasts") ||
          localStorage.getItem("fastHire_cached_broadcasts")
        : null;
    if (cachedBc) {
      const list = JSON.parse(cachedBc);
      if (Array.isArray(list)) {
        unreadBroadcastCount = list.filter((b: any) => !dismissedIds.includes(b.id)).length;
      }
    }
  } catch {}

  const planCount = credits ? getActiveNotifications(credits, userEmail, dismissedIds).length : 0;
  return planCount + unreadBroadcastCount > 0;
}

function getNotifVisualThumb(notif: AppNotification): {
  gradient: string;
  label: string;
  sublabel: string;
} {
  const titleLower = (notif.title || "").toLowerCase();
  if (notif.type === "offer") {
    return {
      gradient: "from-amber-500 via-orange-500 to-rose-500",
      label: "Special Offer",
      sublabel: "Resume Pro",
    };
  }
  if (notif.type === "alert" || notif.type === "expiring") {
    return {
      gradient: "from-rose-600 via-pink-600 to-orange-500",
      label: notif.type === "expiring" ? "Plan Expiring" : "Credits Alert",
      sublabel: "ATS Access",
    };
  }
  if (notif.type === "upgrade" || titleLower.includes("pro max")) {
    return {
      gradient: "from-teal-600 via-emerald-500 to-cyan-600",
      label: "RoleFuse Pro",
      sublabel: "Resume Builder",
    };
  }
  if (titleLower.includes("linkedin")) {
    return {
      gradient: "from-sky-600 via-blue-600 to-indigo-600",
      label: "LinkedIn",
      sublabel: "Profile Sync",
    };
  }
  return {
    gradient: "from-teal-700 via-teal-600 to-emerald-500",
    label: "ATS Resume",
    sublabel: "RoleFuse",
  };
}

export function NotificationBell({ credits, userEmail, compact = false }: NotificationBellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [broadcasts, setBroadcasts] = useState<AppNotification[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  // Load dismissed notifications from localStorage
  useEffect(() => {
    try {
      const stored =
        localStorage.getItem("rolefuse_dismissed_notifications") ||
        localStorage.getItem("fastHire_dismissed_notifications");
      if (stored) {
        setDismissedIds(JSON.parse(stored));
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Fetch live admin broadcasts with 30s auto-refresh
  useEffect(() => {
    let isMounted = true;
    async function loadBroadcasts() {
      try {
        const res = await fetch(`/api/notifications/broadcast?t=${Date.now()}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (isMounted && Array.isArray(data.broadcasts)) {
          const mapped: AppNotification[] = data.broadcasts.map((b: any) => ({
            id: b.id,
            type: b.category || "general",
            title: b.title,
            message: b.message,
            tag: b.tag,
            highlightNumber: b.highlightNumber,
            actionText: b.actionText,
            actionHref: b.actionHref,
            dateStr: b.createdAt ? new Date(b.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : undefined,
            isBroadcast: true,
          }));
          setBroadcasts(mapped);
          try {
            localStorage.setItem("rolefuse_cached_broadcasts", JSON.stringify(mapped));
            localStorage.setItem("fastHire_cached_broadcasts", JSON.stringify(mapped));
          } catch {}
        }
      } catch {
        // silent fail
      }
    }
    loadBroadcasts();
    const interval = setInterval(loadBroadcasts, 30000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  // Also refresh immediately whenever user clicks/opens the bell
  useEffect(() => {
    if (!isOpen) return;
    let isMounted = true;
    fetch(`/api/notifications/broadcast?t=${Date.now()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (isMounted && data && Array.isArray(data.broadcasts)) {
          const mapped: AppNotification[] = data.broadcasts.map((b: any) => ({
            id: b.id,
            type: b.category || "general",
            title: b.title,
            message: b.message,
            tag: b.tag,
            highlightNumber: b.highlightNumber,
            actionText: b.actionText,
            actionHref: b.actionHref,
            dateStr: b.createdAt ? new Date(b.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : undefined,
            isBroadcast: true,
          }));
          setBroadcasts(mapped);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  // Handle outside click to close popover
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    const handleClose = (e: any) => {
      if (e.detail?.source !== "notifications") {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    window.addEventListener("rolefuse_close_popups", handleClose);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("rolefuse_close_popups", handleClose);
    };
  }, [isOpen]);

  const planNotifications = getActiveNotifications(credits, userEmail, dismissedIds);
  const activeBroadcasts = broadcasts.filter((b) => !dismissedIds.includes(b.id));
  const allNotifications = [...activeBroadcasts, ...planNotifications];
  const unreadCount = allNotifications.length;

  const handleDismiss = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = [...dismissedIds, id];
    setDismissedIds(updated);
    try {
      localStorage.setItem("rolefuse_dismissed_notifications", JSON.stringify(updated));
      localStorage.setItem("fastHire_dismissed_notifications", JSON.stringify(updated));
    } catch {
      // Ignore
    }
  };

  const handleClearAll = (e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = [...dismissedIds, ...allNotifications.map((n) => n.id)];
    setDismissedIds(updated);
    try {
      localStorage.setItem("rolefuse_dismissed_notifications", JSON.stringify(updated));
      localStorage.setItem("fastHire_dismissed_notifications", JSON.stringify(updated));
    } catch {
      // Ignore
    }
  };

  if (!userEmail && !credits) {
    return null;
  }

  return (
    <div className="relative inline-flex items-center" ref={containerRef}>
      {/* Bell Button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (!isOpen) {
            window.dispatchEvent(new CustomEvent("rolefuse_close_popups", { detail: { source: "notifications" } }));
          }
          setIsOpen(!isOpen);
        }}
        aria-label="View notifications"
        className={`relative rounded-xl flex items-center justify-center transition-all cursor-pointer ${
          compact
            ? "h-7 w-7 text-slate-500 hover:text-slate-900 hover:bg-slate-100"
            : "h-9 w-9 text-slate-600 hover:text-slate-900 border border-slate-200/90 bg-white hover:bg-slate-50 shadow-xs"
        }`}
      >
        <Bell className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex items-center justify-center pointer-events-none">
            <span className="h-4 min-w-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center ring-2 ring-white shadow-xs">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          </span>
        )}
      </button>

      {/* Notifications Popover Dropdown */}
      {isOpen && (
        <>
          {/* Mobile backdrop for clean dismiss (no blur) */}
          <div
            className="fixed inset-0 sm:hidden z-40"
            onClick={() => setIsOpen(false)}
          />

          <div
            onClick={(e) => e.stopPropagation()}
            className="fixed left-3 right-3 top-16 mx-auto w-auto max-w-[315px] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:mx-0 sm:w-[380px] sm:max-w-[380px] bg-white text-slate-800 border border-slate-200/90 rounded-2xl shadow-xl sm:shadow-2xl p-2.5 sm:p-3.5 space-y-2 sm:space-y-2.5 select-none z-50 animate-in fade-in slide-in-from-top-2 duration-150 max-h-[70vh] sm:max-h-[82vh] flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-1.5 sm:pb-2.5 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="text-[11px] sm:text-sm font-black text-slate-900">Notifications</span>
                {unreadCount > 0 && (
                  <span className="bg-teal-50 border border-teal-200 text-[#0d6e5a] text-[8px] sm:text-[10px] font-extrabold px-1.5 sm:px-2 py-0.2 rounded-full">
                    {unreadCount} new
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="text-[9px] sm:text-xs text-slate-400 hover:text-slate-700 font-semibold transition-colors cursor-pointer"
                >
                  Clear all
                </button>
              )}
            </div>

            {/* Notifications List */}
            {allNotifications.length === 0 ? (
              <div className="py-6 sm:py-8 text-center space-y-1.5">
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-full bg-teal-50 border border-teal-200 flex items-center justify-center mx-auto text-[#0d6e5a]">
                  <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5" />
                </div>
                <p className="text-[11px] sm:text-sm font-bold text-slate-800">You're all caught up!</p>
                <p className="text-[9px] sm:text-xs text-slate-400">No unread notifications at this time.</p>
              </div>
            ) : (
              <div className="space-y-2 sm:space-y-3 max-h-[260px] sm:max-h-[380px] overflow-y-auto pr-0.5">
                {/* Featured Resume-Based Hero Banner */}
                <div className="rounded-xl overflow-hidden relative bg-gradient-to-br from-teal-700 via-emerald-600 to-sky-600 p-3 text-white shadow-xs">
                  <div className="text-center space-y-1.5">
                    <p className="text-[11px] sm:text-xs font-extrabold tracking-tight drop-shadow-xs">
                      RoleFuse ATS Studio
                    </p>
                    <div className="mx-auto max-w-[220px] bg-white/95 text-slate-900 rounded-lg px-2.5 py-1.5 shadow-sm flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="h-5 w-5 rounded-full bg-teal-600 text-white text-[9px] font-black flex items-center justify-center shrink-0">
                          92
                        </span>
                        <span className="text-[9.5px] font-semibold text-slate-700 truncate">
                          ATS Resume Ready
                        </span>
                      </div>
                      <Link
                        href="/dashboard"
                        onClick={() => setIsOpen(false)}
                        className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[9px] font-bold shrink-0 hover:bg-slate-800 transition-colors"
                      >
                        Scan
                      </Link>
                    </div>
                  </div>
                </div>

                {allNotifications.map((notif) => {
                  const isOffer = notif.type === "offer";
                  const isUpdate = notif.type === "update";
                  const isAlert = notif.type === "alert" || notif.type === "expiring";
                  const thumb = getNotifVisualThumb(notif);

                  return (
                    <div
                      key={notif.id}
                      className={`p-2.5 sm:p-3.5 rounded-xl border transition-all relative ${
                        isOffer
                          ? "bg-gradient-to-br from-amber-50/90 via-orange-50/50 to-amber-50/40 border-amber-300/80 shadow-2xs"
                          : isUpdate
                          ? "bg-gradient-to-br from-teal-50/90 via-emerald-50/40 to-teal-50/30 border-teal-300/80 shadow-2xs"
                          : isAlert
                          ? "bg-rose-50/70 border-rose-200/80 text-rose-950"
                          : "bg-slate-50 border-slate-200 text-slate-900"
                      }`}
                    >
                      {/* Delete (X) button */}
                      <button
                        type="button"
                        onClick={(e) => handleDismiss(notif.id, e)}
                        aria-label="Delete message"
                        className="absolute top-2 right-2 text-slate-400 hover:text-slate-700 p-1 rounded-md hover:bg-black/5 transition-colors cursor-pointer z-10"
                      >
                        <X className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      </button>

                      <div className="flex items-start justify-between gap-2.5 pr-5">
                        <div className="min-w-0 flex-1 space-y-1 sm:space-y-1.5">
                          {/* Header Tags & Highlight */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            {notif.tag && (
                              <span
                                className={`text-[8px] sm:text-[10px] font-black uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-md ${
                                  isOffer
                                    ? "bg-amber-200/80 text-amber-900"
                                    : isUpdate
                                    ? "bg-teal-100 text-[#087F6E]"
                                    : "bg-slate-200 text-slate-800"
                                }`}
                              >
                                {notif.tag}
                              </span>
                            )}
                            {notif.highlightNumber && (
                              <span className="text-[9px] sm:text-[11px] font-black text-rose-600 bg-rose-50 border border-rose-200 px-1.5 py-0.2 rounded-md">
                                {notif.highlightNumber}
                              </span>
                            )}
                            {notif.dateStr && (
                              <span className="text-[8px] sm:text-xs text-slate-400 font-semibold ml-auto">
                                {notif.dateStr}
                              </span>
                            )}
                          </div>

                          <div className="text-[11px] sm:text-[13px] font-black text-slate-900 leading-snug">
                            {notif.title}
                          </div>

                          <p className="text-[10px] sm:text-xs text-slate-600 leading-relaxed font-normal">
                            {notif.message}
                          </p>

                          {notif.actionText && notif.actionHref && (
                            <div className="pt-1">
                              <Link
                                href={notif.actionHref}
                                onClick={() => setIsOpen(false)}
                                className={`inline-flex items-center gap-1.5 text-[10px] sm:text-xs font-bold px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-md sm:rounded-lg transition-all cursor-pointer ${
                                  isOffer
                                    ? "bg-amber-600 hover:bg-amber-700 text-white shadow-2xs"
                                    : isUpdate
                                    ? "bg-[#087F6E] hover:bg-[#065F53] text-white shadow-2xs"
                                    : "bg-slate-900 hover:bg-slate-800 text-white"
                                }`}
                              >
                                <span>{notif.actionText}</span>
                                <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                              </Link>
                            </div>
                          )}
                        </div>

                        {/* Right-side Resume-Based Visual Mini Box */}
                        <div
                          className={`w-[74px] h-[54px] sm:w-[88px] sm:h-[64px] rounded-lg bg-gradient-to-br ${thumb.gradient} shrink-0 flex flex-col items-center justify-center p-1.5 text-center text-white shadow-2xs mt-1`}
                        >
                          <span className="text-[7px] sm:text-[8px] font-semibold uppercase tracking-wider opacity-85 leading-none">
                            {thumb.sublabel}
                          </span>
                          <span className="text-[9.5px] sm:text-[11px] font-extrabold leading-tight mt-0.5 drop-shadow-2xs">
                            {thumb.label}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Monthly One-Time Popup Notification.
 *
 * Rules:
 *  - Paid Users expiring within 24 hours: Shows 24-hr urgent expiry popup ("Your plan expires in less than 24 hours").
 *  - Free Users: One popup per month highlighting Pro features and "Upgrade to Best Features" option.
 *  - Premiere Pro Users: One popup per month highlighting Pro Max features and "Upgrade to Best Features" option.
 *  - Pro Max Users with healthy plan: NEVER show upgrade popups.
 *  - Owners: NEVER show popups.
 *  - Dismissal is saved to localStorage per month / per expiry cycle so users are never spammed.
 */
export function MonthlyNotificationModal({
  credits,
  userEmail,
}: {
  credits: CreditInfo | null;
  userEmail?: string | null;
}) {
  const [showModal, setShowModal] = useState(false);
  const [modalDismissKey, setModalDismissKey] = useState<string>("");
  const [modalData, setModalData] = useState<{
    title: string;
    description: string;
    badge: string;
    actionText: string;
    actionHref: string;
    isExpiring?: boolean;
    features?: string[];
  } | null>(null);

  useEffect(() => {
    if (!credits) return;

    const isOwner = credits.isOwner || isOwnerEmail(userEmail || undefined);
    if (isOwner) return;

    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}_${String(now.getMonth() + 1).padStart(2, "0")}`;
    const monthlyStorageKey = `fastHire_monthly_popup_${currentMonthKey}`;

    const planId = (credits.planId || "free").toLowerCase();
    const isPaid = planId === "premium" || planId === "promax" || (credits.paidCredits && credits.paidCredits > 0);

    // 1. Check if paid plan is expiring within 24 hours (before 24 hrs)
    if (isPaid && credits.expiresAt) {
      const expiry = new Date(credits.expiresAt);
      const diffMs = expiry.getTime() - now.getTime();

      // Trigger if expiring in 24 hours or less (diffMs > 0 && diffMs <= 24 * 60 * 60 * 1000)
      if (diffMs > 0 && diffMs <= 24 * 60 * 60 * 1000) {
        const expiryKey = `fastHire_expiring_24h_${expiry.toISOString().slice(0, 10)}`;
        try {
          if (!localStorage.getItem(expiryKey)) {
            const diffHours = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60)));
            const planTitle = planId === "promax" ? "Pro Max" : "Premium Pro";
            const formattedDate = expiry.toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
              year: "numeric",
            });
            setModalDismissKey(expiryKey);
            setModalData({
              badge: "EXPIRES IN 24 HOURS",
              title: `Your ${planTitle} Plan Expires in ${diffHours <= 1 ? "1 hour" : `${diffHours} hours`}`,
              description: `You have ${diffHours <= 1 ? "less than an hour" : `${diffHours} hours`} left on your current billing cycle (${formattedDate}). Renew or upgrade now to keep your ATS optimizations, high-scoring bullet improvers, and exports active without disruption.`,
              actionText: "Renew / Upgrade Plan",
              actionHref: "/dashboard/pricing",
              isExpiring: true,
            });
            setShowModal(true);
            return;
          }
        } catch {
          // ignore storage errors
        }
      }
    }

    // Unsolicited auto-marketing popups disabled as requested by user.
    // Users can access upgrade options cleanly from Pricing page or Notification center.
  }, [credits, userEmail]);

  const handleClose = () => {
    setShowModal(false);
    if (modalDismissKey) {
      try {
        localStorage.setItem(modalDismissKey, "dismissed");
      } catch {
        // Ignore
      }
    }
  };

  if (!showModal || !modalData) return null;

  return (
    <div className="hidden sm:flex fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 items-center justify-center p-4">
      <div className="max-w-md w-full bg-white border border-slate-200 p-6 rounded-2xl space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150 select-none relative">
        {/* Close (X) button */}
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close monthly notification"
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Badge & Icon */}
        <div className="flex items-center gap-3">
          <div
            className={`h-11 w-11 rounded-2xl flex items-center justify-center shrink-0 border ${
              modalData.isExpiring
                ? "bg-amber-50 border-amber-200 text-amber-600"
                : "bg-teal-50 border-teal-200 text-[#0d6e5a]"
            }`}
          >
            {modalData.isExpiring ? (
              <AlertTriangle className="h-5 w-5" />
            ) : (
              <ShieldCheck className="h-5 w-5" />
            )}
          </div>
          <div>
            <span
              className={`text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full border ${
                modalData.isExpiring
                  ? "bg-amber-50 text-amber-800 border-amber-200"
                  : "bg-teal-50 text-[#0d6e5a] border-teal-200"
              }`}
            >
              {modalData.badge}
            </span>
            <h3 className="font-extrabold text-slate-900 text-base mt-1 leading-snug">
              {modalData.title}
            </h3>
          </div>
        </div>

        {/* Description */}
        <p className="text-xs text-slate-600 leading-relaxed font-medium">
          {modalData.description}
        </p>

        {/* Feature Highlights for Free & Premiere Pro Users */}
        {!modalData.isExpiring && modalData.features && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 text-xs text-slate-700">
            {modalData.features.map((feature, i) => (
              <div key={i} className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#0d6e5a] shrink-0" />
                <span className="font-medium text-[11px]">{feature}</span>
              </div>
            ))}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={handleClose}
            className="text-slate-600 hover:text-slate-900 text-xs font-semibold px-4 h-9 rounded-xl border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Dismiss
          </button>
          <Link
            href={modalData.actionHref}
            onClick={handleClose}
            className="bg-[#0d6e5a] hover:bg-[#094d3f] text-white text-xs font-bold px-4 h-9 rounded-xl shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>{modalData.actionText}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
