"use client";

import React, { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { isAdminEmail } from "@/lib/auth";
import { checkIsAdmin } from "@/lib/auth-client";
import {
  Loader2, LogOut, LayoutDashboard, Users, MessageSquare, Inbox,
  Search, TrendingUp, TrendingDown, Wallet, FileText,
  CheckCircle, User as UserIcon, Clock, AlertCircle,
  Trash2, CheckCircle2, RefreshCw, Menu, X,
  Bell, ChevronRight, Activity, BarChart3,
  ArrowUpRight, ArrowDownRight, ArrowRight, Filter, Eye, Send,
  Shield, CreditCard, ShieldCheck, Radio, Tag, Zap, Plus,
  Download
} from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

/* ──────────────────── Types ──────────────────── */
interface UserRecord {
  id: string;
  email: string;
  name: string | null;
  createdAt: string;
  plan: "free" | "premium" | "promax" | "owner";
  isEarlyAccess?: boolean;
  planSource?: string;
  freeUsed: number;
  paidCredits: number;
  scansUsed?: number;
}

interface Ticket {
  id: string;
  userId: string;
  userEmail: string;
  userPlan: string;
  userCredits: number;
  message: string;
  reply: string | null;
  status: "pending" | "replied";
  createdAt: string;
  repliedAt: string | null;
}

type TabKey = "overview" | "users" | "tickets" | "feedback" | "broadcasts";

const PLAN_CONFIG = {
  owner:   { label: "Owner",         bg: "bg-amber-50",   border: "border-amber-200",  text: "text-amber-700" },
  promax:  { label: "Pro Max",       bg: "bg-emerald-50", border: "border-emerald-200",text: "text-emerald-700" },
  premium: { label: "Premium Pro",   bg: "bg-teal-50",    border: "border-teal-200",   text: "text-teal-700" },
  free:    { label: "Free Tier",     bg: "bg-slate-100",  border: "border-slate-300",  text: "text-slate-600" },
};

/* ──────────────────── Dashboard ──────────────────── */
export default function AdminDashboard() {
  const [authLoading, setAuthLoading] = useState(true);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Users
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [analytics, setAnalytics] = useState<any>({ totalOptimizations: 0, totalTickets: 0 });
  const [usersLoading, setUsersLoading] = useState(true);
  const [userSearch, setUserSearch] = useState("");
  const [updatingPlanId, setUpdatingPlanId] = useState<string | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);

  // Tickets
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(true);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [ticketFilter, setTicketFilter] = useState<"all" | "pending" | "replied">("all");
  const [replyText, setReplyText] = useState("");
  const [submittingReply, setSubmittingReply] = useState(false);

  // Feedback
  const [feedbackMessages, setFeedbackMessages] = useState<any[]>([]);
  const [feedbackLoading, setFeedbackLoading] = useState(true);
  const [deletingFeedbackId, setDeletingFeedbackId] = useState<string | null>(null);

  // Broadcasts
  const [broadcasts, setBroadcasts] = useState<any[]>([]);
  const [broadcastsLoading, setBroadcastsLoading] = useState(false);
  const [isCreatingBroadcast, setIsCreatingBroadcast] = useState(false);
  const [bcTitle, setBcTitle] = useState("");
  const [bcMessage, setBcMessage] = useState("");
  const [bcCategory, setBcCategory] = useState<"offer" | "update" | "alert" | "general">("offer");
  const [bcTag, setBcTag] = useState("");
  const [bcHighlightNumber, setBcHighlightNumber] = useState("");
  const [bcActionText, setBcActionText] = useState("");
  const [bcActionHref, setBcActionHref] = useState("");
  const [bcExpiresAt, setBcExpiresAt] = useState("");
  const [submittingBroadcast, setSubmittingBroadcast] = useState(false);
  const [deleteTargetBroadcastId, setDeleteTargetBroadcastId] = useState<string | null>(null);

  // Delete modal targets (replacing window.confirm)
  const [deleteTargetUser, setDeleteTargetUser] = useState<{ id: string; email: string } | null>(null);
  const [showDeleteTicketModal, setShowDeleteTicketModal] = useState(false);
  const [deleteTargetFeedbackId, setDeleteTargetFeedbackId] = useState<string | null>(null);

  const [refreshing, setRefreshing] = useState(false);
  const [growthChartMode, setGrowthChartMode] = useState<"daily" | "cumulative">("daily");

  const sidebarRef = useRef<HTMLDivElement>(null);

  /* ── Auth guard ── */
  useEffect(() => {
    let resolved = false;

    const checkAndInit = async (session: any) => {
      const user = session?.user;
      const token = session?.access_token;
      if (!user) {
        window.location.href = "/";
        return;
      }
      const isAllowed = await checkIsAdmin(user, token);
      if (!isAllowed) {
        toast.error("Access restricted: administrator privileges required.");
        await (supabase as any).auth.signOut().catch(() => {});
        window.location.href = "/";
        return;
      }
      resolved = true;
      setAccessToken(token || null);
      setAuthLoading(false);
      loadUsers(token);
      loadTickets(token);
      loadFeedback(token);
      loadBroadcasts(token);
    };

    const { data: authListener } = (supabase as any).auth.onAuthStateChange(
      async (_event: string, session: any) => {
        if (session?.user) await checkAndInit(session);
      }
    );

    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        await checkAndInit(data.session);
      } else {
        if (typeof window !== "undefined" && window.location.hash.includes("access_token")) return;
        supabase.auth.getUser().then(async ({ data: userData }) => {
          if (userData?.user) {
            const freshSession = (await supabase.auth.getSession()).data.session;
            const isAllowed = await checkIsAdmin(userData.user, freshSession?.access_token);
            if (isAllowed && freshSession) {
              await checkAndInit(freshSession);
              return;
            }
          }
          if (!resolved) window.location.href = "/";
        }).catch(() => { if (!resolved) window.location.href = "/"; });
      }
    });

    return () => { authListener?.subscription?.unsubscribe(); };
  }, []);

  /* ── Close sidebar on outside click (mobile) ── */
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (sidebarOpen && sidebarRef.current && !sidebarRef.current.contains(e.target as Node)) {
        setSidebarOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [sidebarOpen]);

  const authHeaders = (token: string | null) => ({
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  });

  /* ── Data loaders (always no-store for quick, real-time results) ── */
  const loadUsers = async (token = accessToken) => {
    setUsersLoading(true);
    try {
      const res = await fetch(`/api/users?t=${Date.now()}`, {
        headers: authHeaders(token),
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users || []);
        setAnalytics(data.analytics || { totalOptimizations: 0, totalTickets: 0 });
      } else {
        const err = await res.json().catch(() => ({}));
        console.warn("[admin] Users load notice:", err.error);
      }
    } catch (e: any) {
      console.warn("[admin] Error loading users:", e.message);
    } finally {
      setUsersLoading(false);
    }
  };

  const loadTickets = async (token = accessToken) => {
    setTicketsLoading(true);
    try {
      const res = await fetch(`/api/tickets?t=${Date.now()}`, {
        headers: authHeaders(token),
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        const ticketsList = Array.isArray(data) ? data : [];
        setTickets(ticketsList);
        if (ticketsList.length > 0) setSelectedTicket(ticketsList[0]);
      } else {
        const err = await res.json().catch(() => ({}));
        console.warn("[admin] Tickets load notice:", err.error);
      }
    } catch (e: any) {
      console.warn("[admin] Error loading tickets:", e.message);
    } finally {
      setTicketsLoading(false);
    }
  };

  const loadFeedback = async (token = accessToken) => {
    setFeedbackLoading(true);
    try {
      const res = await fetch(`/api/feedback?t=${Date.now()}`, {
        headers: authHeaders(token),
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setFeedbackMessages(Array.isArray(data) ? data : []);
      }
    } catch { toast.error("Error loading feedback."); }
    finally { setFeedbackLoading(false); }
  };

  const loadBroadcasts = async (token = accessToken) => {
    setBroadcastsLoading(true);
    try {
      const res = await fetch(`/api/broadcasts?t=${Date.now()}`, {
        headers: authHeaders(token),
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setBroadcasts(Array.isArray(data.broadcasts) ? data.broadcasts : []);
      }
    } catch {
      toast.error("Error loading broadcasts.");
    } finally {
      setBroadcastsLoading(false);
    }
  };

  const handleCreateBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bcTitle.trim() || !bcMessage.trim()) {
      toast.error("Title and message are required.");
      return;
    }
    setSubmittingBroadcast(true);
    try {
      const res = await fetch("/api/broadcasts", {
        method: "POST",
        headers: authHeaders(accessToken),
        body: JSON.stringify({
          title: bcTitle.trim(),
          message: bcMessage.trim(),
          category: bcCategory,
          tag: bcTag.trim() || undefined,
          highlightNumber: bcHighlightNumber.trim() || undefined,
          actionText: bcActionText.trim() || undefined,
          actionHref: bcActionHref.trim() || undefined,
          expiresAt: bcExpiresAt || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success("Broadcast announcement sent to all users!");
        setBroadcasts(prev => [data.broadcast, ...prev]);
        setBcTitle("");
        setBcMessage("");
        setBcTag("");
        setBcHighlightNumber("");
        setBcActionText("");
        setBcActionHref("");
        setBcExpiresAt("");
        setIsCreatingBroadcast(false);
      } else {
        toast.error(data.error || "Failed to create broadcast.");
      }
    } catch {
      toast.error("Connection error creating broadcast.");
    } finally {
      setSubmittingBroadcast(false);
    }
  };

  const executeDeleteBroadcast = async (id: string) => {
    try {
      const res = await fetch(`/api/broadcasts?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: authHeaders(accessToken),
      });
      if (res.ok) {
        setBroadcasts(prev => prev.filter(b => b.id !== id));
        toast.success("Broadcast removed.");
      } else {
        toast.error("Failed to delete broadcast.");
      }
    } catch {
      toast.error("Connection error.");
    }
  };

  const handleReload = async () => {
    setRefreshing(true);
    setUsersLoading(true);
    setTicketsLoading(true);
    setFeedbackLoading(true);
    setBroadcastsLoading(true);
    try {
      await Promise.allSettled([
        loadUsers(accessToken),
        loadTickets(accessToken),
        loadFeedback(accessToken),
        loadBroadcasts(accessToken)
      ]);
      toast.success("Dashboard reloaded");
    } catch { toast.error("Failed to reload data"); }
    finally { setRefreshing(false); }
  };

  /* ── Actions ── */
  const handleUpdatePlan = async (targetUserId: string, planId: "free" | "premium" | "promax") => {
    setUpdatingPlanId(targetUserId);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: authHeaders(accessToken),
        body: JSON.stringify({ targetUserId, planId }),
      });
      if (res.ok) {
        toast.success(`Plan updated to ${planId}`);
        setUsers(prev => prev.map(u =>
          u.id === targetUserId
            ? { ...u, plan: planId, paidCredits: planId === "premium" ? 20 : planId === "promax" ? 60 : 0 }
            : u
        ));
      } else {
        const errData = await res.json().catch(() => ({}));
        toast.error(errData.error || "Failed to update plan.");
      }
    } catch { toast.error("Connection error."); }
    finally { setUpdatingPlanId(null); }
  };

  const executeDeleteUser = async (targetUserId: string, targetEmail: string) => {
    setDeletingUserId(targetUserId);
    try {
      const res = await fetch(`/api/users?userId=${targetUserId}`, {
        method: "DELETE",
        headers: authHeaders(accessToken),
      });
      if (res.ok) {
        toast.success(`User ${targetEmail} deleted.`);
        setUsers(prev => prev.filter(u => u.id !== targetUserId));
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Failed to delete user.");
      }
    } catch {
      toast.error("Failed to delete user.");
    } finally {
      setDeletingUserId(null);
      setDeleteTargetUser(null);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim()) return;
    setSubmittingReply(true);
    try {
      const res = await fetch("/api/tickets", {
        method: "POST",
        headers: authHeaders(accessToken),
        body: JSON.stringify({ action: "reply", messageId: selectedTicket.id, replyText: replyText.trim() }),
      });
      if (res.ok) {
        toast.success("Reply sent!");
        setReplyText("");
        const updated = tickets.map(t =>
          t.id === selectedTicket.id
            ? { ...t, reply: replyText.trim(), status: "replied" as const, repliedAt: new Date().toISOString() }
            : t
        );
        setTickets(updated);
        setSelectedTicket(updated.find(t => t.id === selectedTicket.id) || null);
      } else toast.error("Failed to send reply.");
    } catch { toast.error("Connection error."); }
    finally { setSubmittingReply(false); }
  };

  const executeDeleteTicket = async () => {
    if (!selectedTicket) return;
    try {
      const res = await fetch("/api/tickets", {
        method: "POST",
        headers: authHeaders(accessToken),
        body: JSON.stringify({ action: "delete", messageId: selectedTicket.id }),
      });
      if (res.ok) {
        toast.success("Ticket deleted.");
        const remaining = tickets.filter(t => t.id !== selectedTicket.id);
        setTickets(remaining);
        setSelectedTicket(remaining.length > 0 ? remaining[0] : null);
      } else toast.error("Failed to delete ticket.");
    } catch { toast.error("Connection error."); }
    finally { setShowDeleteTicketModal(false); }
  };

  const executeDeleteFeedback = async (id: string) => {
    setDeletingFeedbackId(id);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: authHeaders(accessToken),
        body: JSON.stringify({ action: "delete", id }),
      });
      if (res.ok) {
        setFeedbackMessages(prev => prev.filter(f => f.id !== id));
        toast.success("Feedback deleted.");
      }
    } catch { toast.error("Connection error."); }
    finally {
      setDeletingFeedbackId(null);
      setDeleteTargetFeedbackId(null);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    window.location.href = "/";
  };

  /* ── Derived values ── */
  const totalUsers = users.length;
  const promaxUsers = users.filter(u => u.plan === "promax" || u.plan === "owner").length;
  const premiumUsers = users.filter(u => u.plan === "premium").length;
  const freeUsers = users.filter(u => u.plan === "free").length;
  const pendingTickets = tickets.filter(t => t.status === "pending").length;

  const chronologicalUsers = [...users].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const first50UsersList = chronologicalUsers.slice(0, 50);
  const post50UsersList = chronologicalUsers.slice(50);
  const earlyAdopterProCount = first50UsersList.filter(u => u.plan === "premium").length;
  const earlyAdopterExpenses = earlyAdopterProCount * 99;
  const payingUsers = post50UsersList.filter(u => u.plan === "premium" || u.plan === "promax");
  const paidPremium = payingUsers.filter(u => u.plan === "premium").length;
  const paidProMax = payingUsers.filter(u => u.plan === "promax").length;
  const totalRevenue = (analytics?.totalRevenue && analytics.totalRevenue > 0)
    ? analytics.totalRevenue
    : (paidPremium * 104 + paidProMax * 209);
  const totalGatewayDeduction =
    typeof analytics?.totalGatewayDeduction === "number"
      ? analytics.totalGatewayDeduction
      : Math.round(totalRevenue * 0.0236 * 100) / 100;
  const netReceived =
    typeof analytics?.netReceived === "number"
      ? analytics.netReceived
      : Math.max(0, Math.round((totalRevenue - totalGatewayDeduction) * 100) / 100);
  const customerPlanGst =
    typeof analytics?.customerPlanGst === "number"
      ? analytics.customerPlanGst
      : Math.round((totalRevenue - totalRevenue / 1.05) * 100) / 100;
  const netBalance =
    typeof analytics?.netBalance === "number"
      ? analytics.netBalance
      : Math.max(0, Math.round((netReceived - customerPlanGst) * 100) / 100);

  const realPaidCount = analytics?.paidCount || payingUsers.length;
  const conversionRate = totalUsers > 0 ? (((realPaidCount) / totalUsers) * 100).toFixed(1) : "0.0";

  // User registration growth data over last 14 days
  const userGrowthData = React.useMemo(() => {
    const dayMap = new Map<string, number>();
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      dayMap.set(key, 0);
    }
    for (const u of users) {
      if (!u.createdAt) continue;
      const key = new Date(u.createdAt).toISOString().slice(0, 10);
      if (dayMap.has(key)) {
        dayMap.set(key, (dayMap.get(key) || 0) + 1);
      }
    }
    let running = 0;
    return Array.from(dayMap.entries()).map(([dateStr, count]) => {
      running += count;
      const [, m, d] = dateStr.split("-");
      return {
        date: `${m}/${d}`,
        fullDate: dateStr,
        daily: count,
        cumulative: running,
      };
    });
  }, [users]);

  // Monthly revenue & order trends over the last 4 months
  const revenueTrendsData = React.useMemo(() => {
    const monthMap = new Map<string, { revenue: number; orders: number }>();
    const now = new Date();
    for (let i = 3; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = d.toISOString().slice(0, 7);
      monthMap.set(key, { revenue: 0, orders: 0 });
    }

    const payments = analytics?.recentPayments || [];
    for (const p of payments) {
      const pDate = p.createdAt ? new Date(p.createdAt) : now;
      const key = pDate.toISOString().slice(0, 7);
      if (monthMap.has(key)) {
        const prev = monthMap.get(key)!;
        const amt = Number(p.amount) || (p.planId === "promax" ? 209 : 104);
        monthMap.set(key, {
          revenue: prev.revenue + amt,
          orders: prev.orders + 1,
        });
      }
    }

    if (payments.length === 0 && (analytics?.totalRevenue || 0) > 0) {
      const curKey = now.toISOString().slice(0, 7);
      monthMap.set(curKey, {
        revenue: analytics.totalRevenue,
        orders: analytics.paidCount || 1,
      });
    }

    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return Array.from(monthMap.entries()).map(([mStr, item]) => {
      const [y, m] = mStr.split("-");
      const label = `${monthNames[parseInt(m, 10) - 1]} '${y.slice(2)}`;
      return {
        month: label,
        revenue: item.revenue,
        orders: item.orders,
      };
    });
  }, [analytics]);

  const exportUsersToCSV = () => {
    if (users.length === 0) {
      toast.error("No users to export");
      return;
    }
    const headers = ["ID", "Email", "Name", "Plan", "Paid Credits", "Free Used", "Created At"];
    const rows = users.map(u => [
      `"${u.id}"`,
      `"${u.email}"`,
      `"${u.name || ""}"`,
      `"${u.plan}"`,
      u.paidCredits,
      u.freeUsed,
      `"${new Date(u.createdAt).toISOString()}"`,
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `rolefuse_users_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Users CSV exported!");
  };

  const filteredUsers = users.filter(u => {
    const q = userSearch.toLowerCase();
    return u.email.toLowerCase().includes(q) || (u.name || "").toLowerCase().includes(q);
  });

  const filteredTickets = tickets.filter(t => {
    if (ticketFilter === "pending") return t.status === "pending";
    if (ticketFilter === "replied") return t.status === "replied";
    return true;
  });

  /* ── Sidebar nav items ── */
  const navItems = [
    { key: "overview" as TabKey, label: "Overview",        icon: LayoutDashboard, badge: null },
    { key: "users"    as TabKey, label: "Users & Billing", icon: Users,           badge: totalUsers > 0 ? String(totalUsers) : null },
    { key: "tickets"  as TabKey, label: "Support Tickets", icon: MessageSquare,   badge: pendingTickets > 0 ? String(pendingTickets) : null },
    { key: "feedback" as TabKey, label: "Feedback Inbox",  icon: Inbox,           badge: feedbackMessages.length > 0 ? String(feedbackMessages.length) : null },
    { key: "broadcasts" as TabKey, label: "Broadcasts",    icon: Radio,           badge: broadcasts.length > 0 ? String(broadcasts.length) : null },
  ];

  /* ── Loading screen ── */
  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f0f4f8]">
        <div className="text-center space-y-4">
          <div className="relative mx-auto h-14 w-14 rounded-2xl bg-gradient-to-br from-[#0d6e5a] to-[#0f766e] flex items-center justify-center shadow-lg">
            <Loader2 className="h-7 w-7 text-white animate-spin" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-800">Verifying admin access</p>
            <p className="text-xs text-slate-500">Please wait...</p>
          </div>
        </div>
      </div>
    );
  }

  /* ── UI ── */
  return (
    <div className="flex h-screen bg-[#f0f4f8] text-slate-900 font-sans overflow-hidden">
      <Toaster position="top-right" toastOptions={{ style: { background: "#ffffff", color: "#0f172a", border: "1px solid #e2e8f0", fontSize: "12px", fontWeight: "600" } }} />

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="sidebar-overlay lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ── Sidebar ── */}
      <aside
        ref={sidebarRef}
        className={`fixed lg:static inset-y-0 left-0 z-50 w-64 flex flex-col bg-white border-r border-slate-200 shadow-2xl lg:shadow-none transition-transform duration-300 ease-out ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        {/* Sidebar Header */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-2.5">
            <img
              src="/logo.svg"
              alt="RoleFuse Logo"
              className="h-5 w-5 object-contain shrink-0"
            />
            <div>
              <p className="text-sm font-extrabold text-slate-900 leading-tight">RoleFuse</p>
              <p className="text-[9px] font-black text-[#0d6e5a] uppercase tracking-widest leading-tight">Admin Console</p>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden h-7 w-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
          <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 px-3 pt-2 pb-1.5">Navigation</p>
          {navItems.map(({ key, label, icon: Icon, badge }) => (
            <button
              key={key}
              onClick={() => {
                setActiveTab(key);
                setSidebarOpen(false);
                if (key === "feedback") loadFeedback();
              }}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-all group ${
                activeTab === key
                  ? "bg-[#0d6e5a]/10 text-[#0d6e5a] font-extrabold border-l-[3px] border-[#0d6e5a] pl-[9px]"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-semibold border-l-[3px] border-transparent"
              }`}
            >
              <div className="flex items-center gap-3">
                <Icon className={`h-4 w-4 shrink-0 ${activeTab === key ? "text-[#0d6e5a]" : "text-slate-400 group-hover:text-slate-500"}`} />
                <span className="text-[13px]">{label}</span>
              </div>
              {badge && (
                <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-full min-w-[20px] text-center ${
                  key === "tickets" && pendingTickets > 0
                    ? "bg-rose-500 text-white"
                    : activeTab === key
                    ? "bg-[#0d6e5a] text-white"
                    : "bg-slate-200 text-slate-600"
                }`}>
                  {badge}
                </span>
              )}
            </button>
          ))}

          <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 px-3 pt-4 pb-1.5">Actions</p>
          <button
            onClick={() => { handleReload(); setSidebarOpen(false); }}
            disabled={refreshing}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-slate-600 hover:text-[#0d6e5a] hover:bg-teal-50 font-semibold transition-all group disabled:opacity-50 border-l-[3px] border-transparent"
          >
            <RefreshCw className={`h-4 w-4 text-slate-400 group-hover:text-[#0d6e5a] shrink-0 ${refreshing ? "animate-spin" : ""}`} />
            <span className="text-[13px]">{refreshing ? "Reloading..." : "Reload Data"}</span>
          </button>
        </nav>

        {/* Sidebar Footer */}
        <div className="p-3 border-t border-slate-100 shrink-0 space-y-2">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-[#0d6e5a]/5 border border-[#0d6e5a]/15">
            <div className="h-8 w-8 rounded-full bg-gradient-to-br from-[#0d6e5a] to-[#0f766e] flex items-center justify-center text-white shrink-0">
              <Shield className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-black text-slate-900">Administrator</p>
              <p className="text-[10px] text-[#0d6e5a] font-bold">Full Access</p>
            </div>
          </div>
          <button
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-all text-xs font-bold cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* ── Main Content Area ── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">

        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 sm:px-6 shrink-0 shadow-sm z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden h-9 w-9 flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 font-semibold">
              <span>Admin Console</span>
              <ChevronRight className="h-3 w-3" />
              <span className="text-slate-900 font-extrabold">
                {activeTab === "overview" ? "Dashboard" : activeTab === "users" ? "Users & Billing" : activeTab === "tickets" ? "Support Tickets" : activeTab === "feedback" ? "Feedback Inbox" : "Broadcast Announcements"}
              </span>
            </div>
            {/* Mobile title */}
            <span className="sm:hidden font-extrabold text-slate-900 text-sm">
              {activeTab === "overview" ? "Dashboard" : activeTab === "users" ? "Users" : activeTab === "tickets" ? "Tickets" : activeTab === "feedback" ? "Feedback" : "Broadcasts"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
              </span>
              <span className="text-[10px] font-bold text-emerald-700">System Live</span>
            </div>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">

          {/* ══ TAB: OVERVIEW ══ */}
          {activeTab === "overview" && (
            <div className="space-y-6 animate-in fade-in duration-200 max-w-7xl mx-auto">
              <div>
                <h1 className="text-xl font-black text-slate-900">Dashboard Overview</h1>
                <p className="text-xs text-slate-500 mt-0.5">Real-time platform metrics and health at a glance.</p>
              </div>

              {/* Revenue Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {usersLoading ? (
                  [0,1,2,3].map(i => (
                    <div key={i} className="admin-card p-5 space-y-3">
                      <div className="skeleton h-4 w-20" />
                      <div className="skeleton h-7 w-24" />
                      <div className="skeleton h-3 w-32" />
                    </div>
                  ))
                ) : (
                  [
                    { label: "Gross Revenue",  value: `₹${totalRevenue.toLocaleString("en-IN")}`,                                           sub: `${realPaidCount} paying users`,                                                       cardCls: "bg-emerald-50/45 border-emerald-200/70", iconBg: "bg-emerald-100/80", iconColor: "text-emerald-700", icon: TrendingUp },
                    { label: "Net Received",   value: `₹${netReceived.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`,             sub: `After 2% Razorpay fee + 18% GST (-₹${totalGatewayDeduction.toFixed(2)})`,            cardCls: "bg-teal-50/45 border-teal-200/70",       iconBg: "bg-teal-100/80",    iconColor: "text-teal-700",    icon: Wallet },
                    { label: "Early Adopters", value: `₹${earlyAdopterExpenses.toLocaleString("en-IN")}`,                                  sub: `${earlyAdopterProCount} free early users`,                                            cardCls: "bg-rose-50/50 border-rose-200/70",       iconBg: "bg-rose-100/80",    iconColor: "text-rose-600",    icon: TrendingDown },
                    { label: "Net Balance",    value: `₹${netBalance.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`,              sub: `After 5% plan GST (-₹${customerPlanGst.toFixed(0)}) & gateway fees`,                   cardCls: "bg-sky-50/45 border-sky-200/70",         iconBg: "bg-sky-100/80",     iconColor: "text-sky-700",     icon: BarChart3 },
                  ].map((card, i) => (
                    <div key={i} className={`rounded-2xl border p-5 space-y-4 shadow-2xs transition-colors ${card.cardCls}`}>
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">{card.label}</span>
                        <div className={`h-8 w-8 rounded-lg ${card.iconBg} flex items-center justify-center`}>
                          <card.icon className={`h-4 w-4 ${card.iconColor}`} />
                        </div>
                      </div>
                      <div>
                        <p className="text-2xl font-black text-slate-900">{card.value}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5 font-medium">{card.sub}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* KPI Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {usersLoading ? (
                  [0,1,2,3].map(i => (
                    <div key={i} className="admin-card p-5 flex items-center justify-between">
                      <div className="space-y-2">
                        <div className="skeleton h-2.5 w-20" />
                        <div className="skeleton h-7 w-12" />
                      </div>
                      <div className="skeleton h-10 w-10 rounded-xl" />
                    </div>
                  ))
                ) : (
                  [
                    { label: "Total Users",  value: totalUsers,   cardCls: "bg-indigo-50/40 border-indigo-200/70",   iconBg: "bg-indigo-100/80",  iconColor: "text-indigo-700",  valColor: "text-slate-900",   icon: Users },
                    { label: "Pro Max",      value: promaxUsers,  cardCls: "bg-emerald-50/45 border-emerald-200/70", iconBg: "bg-emerald-100/80", iconColor: "text-emerald-700", valColor: "text-emerald-700", icon: ShieldCheck },
                    { label: "Premium Pro",  value: premiumUsers, cardCls: "bg-teal-50/45 border-teal-200/70",       iconBg: "bg-teal-100/80",    iconColor: "text-teal-700",    valColor: "text-teal-700",    icon: CheckCircle2 },
                    { label: "Free Tier",    value: freeUsers,    cardCls: "bg-slate-50/80 border-slate-200/80",     iconBg: "bg-slate-100",      iconColor: "text-slate-600",   valColor: "text-slate-700",   icon: UserIcon },
                  ].map((kpi, i) => (
                    <div key={i} className={`rounded-2xl border p-5 flex items-center justify-between shadow-2xs transition-colors ${kpi.cardCls}`}>
                      <div>
                        <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">{kpi.label}</span>
                        <span className={`text-2xl font-black ${kpi.valColor}`}>{kpi.value}</span>
                      </div>
                      <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${kpi.iconBg}`}>
                        <kpi.icon className={`h-5 w-5 ${kpi.iconColor}`} />
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Visual Analytics Suite: Shimmer while loading */}
              {usersLoading ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-4 admin-card p-6 space-y-4">
                    <div className="skeleton h-4 w-32" />
                    <div className="skeleton h-36 w-36 rounded-full mx-auto" />
                    <div className="space-y-2">
                      <div className="skeleton h-3 w-full" />
                      <div className="skeleton h-3 w-4/5" />
                    </div>
                  </div>
                  <div className="lg:col-span-5 admin-card p-6 space-y-4">
                    <div className="skeleton h-4 w-44" />
                    <div className="skeleton h-44 w-full rounded-xl" />
                    <div className="skeleton h-3 w-2/3" />
                  </div>
                  <div className="lg:col-span-3 admin-card p-6 space-y-4">
                    <div className="skeleton h-4 w-32" />
                    <div className="space-y-3">
                      <div className="skeleton h-3 w-full" />
                      <div className="skeleton h-3 w-5/6" />
                      <div className="skeleton h-3 w-2/3" />
                    </div>
                    <div className="skeleton h-16 w-full rounded-xl" />
                  </div>
                </div>
              ) : (() => {
                // 1. Donut chart geometry (radius 52, circumference ~326.73)
                const donutR = 52;
                const donutC = 2 * Math.PI * donutR;
                const safeTotal = Math.max(1, totalUsers);
                const promaxPct = (promaxUsers / safeTotal) * 100;
                const premiumPct = (premiumUsers / safeTotal) * 100;
                const freePct = Math.max(0, 100 - promaxPct - premiumPct);

                const promaxLen = (promaxPct / 100) * donutC;
                const premiumLen = (premiumPct / 100) * donutC;
                const freeLen = (freePct / 100) * donutC;

                // 2. Last 14 days signup trend (using local calendar dates for accuracy)
                const toLocalDateKey = (dateInput: Date | string) => {
                  const dt = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
                  if (Number.isNaN(dt.getTime())) return "";
                  const y = dt.getFullYear();
                  const m = String(dt.getMonth() + 1).padStart(2, "0");
                  const day = String(dt.getDate()).padStart(2, "0");
                  return `${y}-${m}-${day}`;
                };

                const countsByDay = new Map<string, number>();
                for (const u of users) {
                  const k = toLocalDateKey(u.createdAt);
                  if (k) countsByDay.set(k, (countsByDay.get(k) || 0) + 1);
                }

                const days14Raw = Array.from({ length: 14 }, (_, idx) => {
                  const d = new Date();
                  d.setHours(0, 0, 0, 0);
                  d.setDate(d.getDate() - (13 - idx));
                  const key = toLocalDateKey(d);
                  const label = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
                  const daily = countsByDay.get(key) || 0;
                  return { key, label, daily };
                });

                const windowStartKey = days14Raw[0]?.key || "";
                let runningTotal = users.filter((u) => {
                  const k = toLocalDateKey(u.createdAt);
                  return k && k < windowStartKey;
                }).length;

                const days14 = days14Raw.map((d) => {
                  runningTotal += d.daily;
                  return { ...d, cumulative: runningTotal };
                });

                const chartSeries = days14.map((d) =>
                  growthChartMode === "daily" ? d.daily : d.cumulative
                );
                const rawMax = Math.max(...chartSeries, 0);
                const yMax = rawMax === 0 ? 4 : Math.ceil(rawMax / 4) * 4 || rawMax;
                const yMin = growthChartMode === "cumulative" ? Math.max(0, Math.floor(Math.min(...chartSeries) * 0.9)) : 0;
                const ySpan = Math.max(1, yMax - yMin);

                // Matplotlib-style SVG coordinate space (520 x 190)
                const svgW = 520;
                const svgH = 190;
                const padL = 36;
                const padR = 14;
                const padT = 14;
                const padB = 28;
                const plotW = svgW - padL - padR;
                const plotH = svgH - padT - padB;

                const points = days14.map((d, idx) => {
                  const val = growthChartMode === "daily" ? d.daily : d.cumulative;
                  const x = padL + (idx / 13) * plotW;
                  const y = padT + plotH - ((val - yMin) / ySpan) * plotH;
                  return { x, y, val, label: d.label };
                });

                const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
                const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
                const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
                  y: padT + plotH - t * plotH,
                  val: Math.round(yMin + t * ySpan),
                }));
                const total14DaySignups = days14.reduce((s, d) => s + d.daily, 0);

                // 3. Funnel & Support SLA metrics
                const activeScanners = users.filter((u) => u.freeUsed > 0 || u.plan !== "free").length;
                const paidTotal = promaxUsers + premiumUsers;
                const conversionRate = totalUsers > 0 ? ((paidTotal / totalUsers) * 100).toFixed(1) : "0.0";
                const repliedTickets = tickets.filter((t) => t.status === "replied").length;
                const pendingTickets = tickets.filter((t) => t.status === "pending").length;
                const slaPct = tickets.length > 0 ? Math.round((repliedTickets / tickets.length) * 100) : 100;

                return (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Card 1: Subscription Donut Chart */}
                    <div className="lg:col-span-4 admin-card p-6 flex flex-col justify-between space-y-5">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <Activity className="h-4 w-4 text-[#0d6e5a]" />
                            Plan Mix
                          </h3>
                          <p className="text-[11px] text-slate-500 mt-0.5">Live tier distribution</p>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-extrabold text-emerald-700">
                          {conversionRate}% Paid
                        </span>
                      </div>

                      <div className="flex items-center justify-center py-2">
                        <div className="relative flex items-center justify-center">
                          <svg width={140} height={140} className="-rotate-90">
                            <circle cx={70} cy={70} r={donutR} fill="none" stroke="#f1f5f9" strokeWidth={16} />
                            <circle
                              cx={70}
                              cy={70}
                              r={donutR}
                              fill="none"
                              stroke="#6366f1"
                              strokeWidth={16}
                              strokeDasharray={`${freeLen} ${donutC}`}
                              strokeDashoffset={0}
                            />
                            <circle
                              cx={70}
                              cy={70}
                              r={donutR}
                              fill="none"
                              stroke="#0ea5e9"
                              strokeWidth={16}
                              strokeDasharray={`${premiumLen} ${donutC}`}
                              strokeDashoffset={-freeLen}
                            />
                            <circle
                              cx={70}
                              cy={70}
                              r={donutR}
                              fill="none"
                              stroke="#10b981"
                              strokeWidth={16}
                              strokeDasharray={`${promaxLen} ${donutC}`}
                              strokeDashoffset={-(freeLen + premiumLen)}
                            />
                          </svg>
                          <div className="absolute text-center">
                            <div className="text-2xl font-black text-slate-900 leading-none">{totalUsers}</div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">Users</div>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2 text-xs">
                        {[
                          { label: "Pro Max", count: promaxUsers, pct: Math.round(promaxPct), dot: "bg-emerald-500" },
                          { label: "Premium Pro", count: premiumUsers, pct: Math.round(premiumPct), dot: "bg-sky-500" },
                          { label: "Free Tier", count: freeUsers, pct: Math.round(freePct), dot: "bg-indigo-500" },
                        ].map((row) => (
                          <div key={row.label} className="flex items-center justify-between">
                            <span className="flex items-center gap-2 font-semibold text-slate-700">
                              <span className={`h-2.5 w-2.5 rounded-full ${row.dot}`} />
                              {row.label}
                            </span>
                            <span className="font-bold text-slate-900 tabular-nums">
                              {row.count} <span className="text-slate-400 font-normal">({row.pct}%)</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Card 2: User Registration Growth (Last 14 Days) — Matplotlib Style */}
                    <div className="lg:col-span-5 admin-card p-6 flex flex-col justify-between space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <BarChart3 className="h-4 w-4 text-indigo-600" />
                            User Registration Growth (Last 14 Days)
                          </h3>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            +{total14DaySignups} new signups in last 14 days
                          </p>
                        </div>

                        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-[10px] font-bold">
                          <button
                            type="button"
                            onClick={() => setGrowthChartMode("daily")}
                            className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                              growthChartMode === "daily" ? "bg-white text-indigo-600 shadow-2xs" : "text-slate-500 hover:text-slate-800"
                            }`}
                          >
                            Daily
                          </button>
                          <button
                            type="button"
                            onClick={() => setGrowthChartMode("cumulative")}
                            className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                              growthChartMode === "cumulative" ? "bg-white text-emerald-600 shadow-2xs" : "text-slate-500 hover:text-slate-800"
                            }`}
                          >
                            Cumulative
                          </button>
                        </div>
                      </div>

                      <div className="w-full overflow-hidden">
                        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-auto select-none">
                          <defs>
                            <linearGradient id="mplAreaFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor={growthChartMode === "daily" ? "#4f46e5" : "#059669"} stopOpacity="0.24" />
                              <stop offset="100%" stopColor={growthChartMode === "daily" ? "#4f46e5" : "#059669"} stopOpacity="0.02" />
                            </linearGradient>
                          </defs>

                          {/* Horizontal dashed gridlines & Y-axis ticks */}
                          {yTicks.map((tick, idx) => (
                            <g key={idx}>
                              <line
                                x1={padL}
                                y1={tick.y}
                                x2={svgW - padR}
                                y2={tick.y}
                                stroke="#cbd5e1"
                                strokeWidth={1}
                                strokeDasharray="3 3"
                                opacity={0.75}
                              />
                              <text
                                x={padL - 6}
                                y={tick.y + 3}
                                textAnchor="end"
                                fontSize={9.5}
                                fill="#64748b"
                                fontFamily="ui-monospace, monospace"
                              >
                                {tick.val}
                              </text>
                            </g>
                          ))}

                          {/* Left & bottom matplotlib spines */}
                          <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#64748b" strokeWidth={1.2} />
                          <line x1={padL} y1={padT + plotH} x2={svgW - padR} y2={padT + plotH} stroke="#64748b" strokeWidth={1.2} />

                          {/* Shaded area under curve */}
                          <path d={areaPath} fill="url(#mplAreaFill)" />

                          {/* Plotted line */}
                          <path
                            d={linePath}
                            fill="none"
                            stroke={growthChartMode === "daily" ? "#4f46e5" : "#059669"}
                            strokeWidth={2.2}
                            strokeLinejoin="round"
                            strokeLinecap="round"
                          />

                          {/* Data markers + X-axis ticks */}
                          {points.map((p, idx) => (
                            <g key={idx}>
                              <circle
                                cx={p.x}
                                cy={p.y}
                                r={3.5}
                                fill="#ffffff"
                                stroke={growthChartMode === "daily" ? "#4f46e5" : "#059669"}
                                strokeWidth={2}
                              >
                                <title>{`${p.label}: ${p.val} users`}</title>
                              </circle>
                              {(idx === 0 || idx === 3 || idx === 6 || idx === 9 || idx === 13) && (
                                <text
                                  x={p.x}
                                  y={padT + plotH + 15}
                                  textAnchor="middle"
                                  fontSize={9}
                                  fill="#64748b"
                                  fontFamily="ui-monospace, monospace"
                                >
                                  {p.label}
                                </text>
                              )}
                            </g>
                          ))}
                        </svg>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                        <span>Total Optimizations: <strong className="text-slate-900">{analytics.totalOptimizations}</strong></span>
                        <span>Feedback Items: <strong className="text-slate-900">{feedbackMessages.length}</strong></span>
                      </div>
                    </div>

                    {/* Card 3: Conversion Funnel & Support SLA */}
                    <div className="lg:col-span-3 admin-card p-6 flex flex-col justify-between space-y-5">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                          <TrendingUp className="h-4 w-4 text-[#0d6e5a]" />
                          Funnel &amp; Support SLA
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">Activation &amp; resolution rate</p>
                      </div>

                      <div className="space-y-3">
                        {[
                          { label: "Registered", value: totalUsers, pct: 100, color: "bg-indigo-500" },
                          { label: "Active Users", value: activeScanners, pct: Math.round((activeScanners / safeTotal) * 100), color: "bg-sky-500" },
                          { label: "Paid Plans", value: paidTotal, pct: Math.round((paidTotal / safeTotal) * 100), color: "bg-emerald-500" },
                        ].map((step) => (
                          <div key={step.label} className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-slate-700">{step.label}</span>
                              <span className="font-bold text-slate-900 tabular-nums">
                                {step.value} <span className="text-slate-400 font-normal">({step.pct}%)</span>
                              </span>
                            </div>
                            <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                              <div className={`h-full rounded-full ${step.color}`} style={{ width: `${step.pct}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-700">Ticket Resolution</span>
                          <span className="font-black text-[#0d6e5a]">{slaPct}%</span>
                        </div>
                        <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                          <div className="h-full bg-[#0d6e5a] rounded-full" style={{ width: `${slaPct}%` }} />
                        </div>
                        <div className="flex justify-between text-[10px] text-slate-500 pt-0.5">
                          <span>{repliedTickets} resolved</span>
                          <span className={pendingTickets > 0 ? "text-amber-600 font-bold" : ""}>{pendingTickets} pending</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Offer Claims Tracker */}
              <div className="admin-card p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Tag className="h-4 w-4 text-amber-600" />
                      Winter Sale Offer Claims
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">Logged-in users who clicked the Claim button (fulfill within 24 hrs)</p>
                  </div>
                  <span className="text-xs font-black px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 tabular-nums">
                    {usersLoading ? "—" : `${analytics.offerClaimCount ?? (analytics.offerClaims?.length || 0)} claimed`}
                  </span>
                </div>
                {usersLoading ? (
                  <div className="space-y-2.5">
                    {[0, 1, 2].map(i => (
                      <div key={i} className="flex items-center justify-between p-3 rounded-xl border border-slate-100">
                        <div className="space-y-1.5">
                          <div className="skeleton h-3 w-36" />
                          <div className="skeleton h-2.5 w-48" />
                        </div>
                        <div className="skeleton h-5 w-20 rounded-full" />
                      </div>
                    ))}
                  </div>
                ) : !analytics.offerClaims || analytics.offerClaims.length === 0 ? (
                  <div className="text-center py-6 text-xs text-slate-400">
                    No offer claims recorded yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                    {analytics.offerClaims.map((claim: any) => (
                      <div key={claim.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{claim.name || "User"}</p>
                          <p className="text-[11px] text-slate-500 truncate">{claim.email}</p>
                        </div>
                        <div className="text-right shrink-0 space-y-0.5">
                          <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700">
                            Claimed
                          </span>
                          <p className="text-[10px] text-slate-400 tabular-nums">
                            {new Date(claim.claimedAt).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Analytics Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Plan distribution */}
                <div className="admin-card p-6 space-y-5">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Activity className="h-4 w-4 text-[#0d6e5a]" />
                      Subscription Distribution
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">Active users per pricing tier</p>
                  </div>
                  <div className="space-y-4">
                    {[
                      { label: "Pro Max",     count: promaxUsers,  gradFrom: "#0d6e5a", gradTo: "#0f766e", textColor: "text-[#0d6e5a]",  icon: ShieldCheck },
                      { label: "Premium Pro", count: premiumUsers, gradFrom: "#0f766e", gradTo: "#14b8a6", textColor: "text-teal-700",    icon: CheckCircle2 },
                      { label: "Free Tier",   count: freeUsers,    gradFrom: "#94a3b8", gradTo: "#cbd5e1", textColor: "text-slate-500",   icon: UserIcon },
                    ].map((tier, i) => {
                      const pct = totalUsers > 0 ? Math.round((tier.count / totalUsers) * 100) : 0;
                      return (
                        <div key={i} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className={`${tier.textColor} flex items-center gap-1.5 font-bold`}>
                              <tier.icon className="h-3.5 w-3.5" />
                              {tier.label}
                            </span>
                            <span className="text-slate-600 font-bold">
                              {tier.count} <span className="text-slate-400 font-normal">({pct}%)</span>
                            </span>
                          </div>
                          <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                              style={{ width: `${pct}%`, background: `linear-gradient(to right, ${tier.gradFrom}, ${tier.gradTo})` }}
                              className="h-full rounded-full transition-all duration-700"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Platform stats */}
                <div className="admin-card p-6 space-y-5">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <BarChart3 className="h-4 w-4 text-[#0d6e5a]" />
                      Platform Activity
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">Key resume & credit metrics</p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { label: "Total Optimizations", value: `${analytics.totalOptimizations}`, icon: FileText,     iconColor: "text-[#0d6e5a]", bg: "bg-[#0d6e5a]/5 border-[#0d6e5a]/10" },
                      { label: "Support Tickets",      value: `${analytics.totalTickets}`,       icon: MessageSquare, iconColor: "text-amber-600",  bg: "bg-amber-50 border-amber-100" },
                      { label: "Active Paid Credits",  value: `${users.reduce((a, u) => a + (u.paidCredits > 9999 ? 0 : u.paidCredits), 0)}`, icon: Wallet, iconColor: "text-teal-700", bg: "bg-teal-50 border-teal-100" },
                      { label: "Avg Free Used",        value: `${totalUsers > 0 ? (users.reduce((a, u) => a + u.freeUsed, 0) / totalUsers).toFixed(1) : "0.0"}`, icon: BarChart3, iconColor: "text-blue-600", bg: "bg-blue-50 border-blue-100" },
                    ].map((stat, i) => (
                      <div key={i} className={`border p-4 rounded-xl flex items-start gap-3 ${stat.bg}`}>
                        <div className="h-8 w-8 rounded-lg bg-white flex items-center justify-center shrink-0 shadow-sm border border-slate-200/50">
                          <stat.icon className={`h-4 w-4 ${stat.iconColor}`} />
                        </div>
                        <div>
                          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wide leading-tight">{stat.label}</p>
                          <p className="text-xl font-black text-slate-900 leading-tight">{stat.value}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Financial Health Summary strip */}
              <div className="admin-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 border-l-4 border-l-[#0d6e5a] bg-gradient-to-r from-emerald-50/50 via-white to-teal-50/30">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-[#0d6e5a]/10 flex items-center justify-center shrink-0">
                    <TrendingUp className="h-5 w-5 text-[#0d6e5a]" />
                  </div>
                  <div>
                    <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">Financial & Conversion Health</h3>
                    <p className="text-[11px] text-slate-500">Live platform SaaS metrics based on registered user records</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs text-slate-600 font-medium">
                  <span>Collected: <strong className="text-slate-900 font-extrabold">₹{totalRevenue.toLocaleString()}</strong></span>
                  <span className="text-slate-300">·</span>
                  <span>Paying Users: <strong className="text-[#0d6e5a] font-extrabold">{realPaidCount}</strong></span>
                  <span className="text-slate-300">·</span>
                  <span>Total Users: <strong className="text-slate-900 font-extrabold">{totalUsers}</strong></span>
                  <span className="text-slate-300">·</span>
                  <span>Conversion: <strong className="text-emerald-700 font-extrabold">{conversionRate}%</strong></span>
                </div>
              </div>

              {/* Monthly Revenue Trends */}
              <div className="grid grid-cols-1 gap-6">
                {/* Chart 2: Monthly Revenue Trends */}
                <div className="admin-card p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <TrendingUp className="h-4 w-4 text-[#0d6e5a]" />
                        Monthly Revenue & Orders
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">Razorpay transaction volume over past 4 months</p>
                    </div>
                    <span className="text-xs font-black text-slate-900 bg-slate-100 px-2.5 py-1 rounded-lg">
                      ₹{totalRevenue.toLocaleString()} Total
                    </span>
                  </div>

                  <div className="h-48 w-full pt-4">
                    {(() => {
                      const maxRev = Math.max(...revenueTrendsData.map(d => d.revenue), 1000);
                      return (
                        <div className="h-full flex flex-col justify-end">
                          <div className="grid grid-cols-4 gap-4 h-36 items-end pb-2 border-b border-slate-100">
                            {revenueTrendsData.map((d, i) => {
                              const hPct = Math.max(Math.round((d.revenue / maxRev) * 100), 8);
                              return (
                                <div key={i} className="flex flex-col items-center gap-1.5 h-full justify-end group">
                                  <span className="text-[10px] font-black text-slate-700 opacity-0 group-hover:opacity-100 transition-opacity">
                                    ₹{d.revenue}
                                  </span>
                                  <div
                                    style={{ height: `${hPct}%` }}
                                    className="w-full max-w-[48px] bg-gradient-to-t from-[#0d6e5a] to-[#14b8a6] rounded-t-lg transition-all duration-500 group-hover:brightness-110 shadow-xs"
                                  />
                                </div>
                              );
                            })}
                          </div>
                          <div className="grid grid-cols-4 gap-4 text-center text-[10px] text-slate-500 font-bold pt-2">
                            {revenueTrendsData.map((d, i) => (
                              <div key={i} className="flex flex-col">
                                <span>{d.month}</span>
                                <span className="text-[9px] text-slate-400 font-normal">{d.orders} orders</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Recent Real Payments Feed */}
              {Array.isArray(analytics?.recentPayments) && analytics.recentPayments.length > 0 && (
                <div className="admin-card p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <CreditCard className="h-4 w-4 text-[#0d6e5a]" />
                        Recent Live Transactions
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">Verified payment captures from Razorpay</p>
                    </div>
                    <span className="text-xs font-bold text-slate-500">
                      {analytics.recentPayments.length} transactions
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="text-[10px] uppercase font-bold text-slate-400 border-b border-slate-100 bg-slate-50/50">
                        <tr>
                          <th className="py-2.5 px-3">Transaction ID</th>
                          <th className="py-2.5 px-3">Candidate</th>
                          <th className="py-2.5 px-3">Plan</th>
                          <th className="py-2.5 px-3">Amount</th>
                          <th className="py-2.5 px-3">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {analytics.recentPayments.slice(0, 10).map((p: any, i: number) => (
                          <tr key={i} className="hover:bg-slate-50/50 transition-colors">
                            <td className="py-2.5 px-3 font-mono text-[10px] text-slate-500">{p.id || "tx_direct"}</td>
                            <td className="py-2.5 px-3 font-bold text-slate-900">{p.email}</td>
                            <td className="py-2.5 px-3">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-teal-50 text-[#0d6e5a] border border-teal-200">
                                {p.planId || "Pro"}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-extrabold text-slate-900">₹{p.amount || 0}</td>
                            <td className="py-2.5 px-3 text-slate-400 text-[10px]">
                              {p.createdAt ? new Date(p.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "Recent"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Quick actions */}
              <div className="admin-card p-6">
                <h3 className="text-sm font-bold text-slate-900 mb-4">Quick Actions</h3>
                <div className="flex flex-wrap gap-3">
                  <button onClick={() => setActiveTab("users")} className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0d6e5a]/10 text-[#0d6e5a] text-xs font-bold hover:bg-[#0d6e5a]/15 transition-colors cursor-pointer">
                    <Users className="h-3.5 w-3.5" />
                    Manage Users
                  </button>
                  <button onClick={() => setActiveTab("tickets")} className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-50 text-amber-700 text-xs font-bold hover:bg-amber-100 transition-colors cursor-pointer">
                    <MessageSquare className="h-3.5 w-3.5" />
                    View Tickets
                    {pendingTickets > 0 && (
                      <span className="bg-rose-500 text-white rounded-full text-[9px] px-1.5 py-0.5">{pendingTickets}</span>
                    )}
                  </button>
                  <button onClick={() => { setActiveTab("feedback"); loadFeedback(); }} className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-50 text-sky-700 text-xs font-bold hover:bg-sky-100 transition-colors cursor-pointer">
                    <Inbox className="h-3.5 w-3.5" />
                    Feedback Inbox
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ══ TAB: USERS ══ */}
          {activeTab === "users" && (
            <div className="space-y-6 animate-in fade-in duration-200 max-w-7xl mx-auto">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-black text-slate-900">Users & Billing</h1>
                  <p className="text-xs text-slate-500 mt-0.5">Search and manage all registered users and their subscription tiers.</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={exportUsersToCSV}
                    className="flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-slate-500" />
                    Export CSV
                  </button>
                </div>
              </div>

              <div className="admin-card p-5 space-y-4">
                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    value={userSearch}
                    onChange={e => setUserSearch(e.target.value)}
                    placeholder="Search by email or name..."
                    className="w-full h-11 pl-10 pr-4 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 outline-none focus:bg-white focus:border-[#0d6e5a] focus:ring-2 focus:ring-[#0d6e5a]/10 transition-all"
                  />
                </div>

                {usersLoading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {[0,1,2].map(i => (
                      <div key={i} className="border border-slate-200 rounded-xl p-4 space-y-4">
                        <div className="flex items-start gap-3">
                          <div className="skeleton h-9 w-9 rounded-full shrink-0" />
                          <div className="space-y-1.5 flex-1">
                            <div className="skeleton h-3 w-24" />
                            <div className="skeleton h-2.5 w-36" />
                          </div>
                          <div className="skeleton h-5 w-14 rounded-full" />
                        </div>
                        <div className="border-t border-slate-100 pt-3 space-y-1.5">
                          <div className="skeleton h-2.5 w-full" />
                          <div className="skeleton h-2.5 w-3/4" />
                        </div>
                        <div className="border-t border-slate-100 pt-3">
                          <div className="skeleton h-8 w-full rounded-lg" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : userSearch.trim() === "" ? (
                  <div className="text-center py-14 text-slate-400">
                    <Search className="h-8 w-8 mx-auto mb-3 opacity-40" />
                    <p className="text-sm font-semibold text-slate-600">Search to find users</p>
                    <p className="text-xs mt-1">{totalUsers} total registered users</p>
                  </div>
                ) : filteredUsers.length === 0 ? (
                  <div className="text-center py-12">
                    <AlertCircle className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-bold text-slate-700">No results for "{userSearch}"</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredUsers.map(u => {
                      const cfg = PLAN_CONFIG[u.plan] || PLAN_CONFIG.free;
                      const initials = (u.name || u.email)[0]?.toUpperCase() || "?";
                      return (
                        <div key={u.id} className="border border-slate-200 rounded-xl p-4 space-y-3 bg-white hover:border-slate-300 hover:shadow-md transition-all">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="h-9 w-9 rounded-full bg-gradient-to-br from-[#0d6e5a]/20 to-teal-100 flex items-center justify-center text-[#0d6e5a] font-black text-sm shrink-0">
                                {initials}
                              </div>
                              <div className="min-w-0">
                                <p className="font-extrabold text-slate-900 text-xs truncate">{u.name || "Anonymous"}</p>
                                <p className="text-[10px] text-slate-500 font-medium truncate">{u.email}</p>
                              </div>
                            </div>
                            <span className={`text-[9px] font-black px-2 py-0.5 rounded-full border shrink-0 ${cfg.bg} ${cfg.border} ${cfg.text}`}>
                              {cfg.label}
                              {u.planSource && u.plan !== "free" && u.plan !== "owner" ? ` • ${u.planSource}` : ""}
                            </span>
                          </div>
                          <div className="border-t border-slate-100 pt-3 space-y-1.5 text-[11px] font-medium text-slate-500">
                            <div className="flex justify-between">
                              <span>Registered:</span>
                              <span className="text-slate-800 font-semibold">{new Date(u.createdAt).toLocaleDateString()}</span>
                            </div>
                            <div className="flex justify-between">
                              <span>Total scans used:</span>
                              <span className="text-slate-800 font-semibold">{u.scansUsed ?? 0}</span>
                            </div>
                            <div className="flex justify-between">
                              <span>Free scans used:</span>
                              <span className="text-slate-800 font-semibold">{u.freeUsed}</span>
                            </div>
                            <div className="flex justify-between">
                              <span>Credits remaining:</span>
                              <span className="text-[#0d6e5a] font-bold">
                                {u.plan === "owner" || u.paidCredits > 9999
                                  ? "Unlimited"
                                  : u.plan === "promax"
                                  ? `${Math.min(u.paidCredits, 60)} / 60`
                                  : u.plan === "premium"
                                  ? `${Math.min(u.paidCredits, 20)} / 20`
                                  : `${u.paidCredits}`}
                              </span>
                            </div>
                          </div>
                          <div className="border-t border-slate-100 pt-3 flex items-center justify-between gap-2">
                            <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Modify Plan</span>
                            {u.plan === "owner" ? (
                              <span className="text-[9px] text-[#0d6e5a] font-bold bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-md">👑 Owner</span>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                {updatingPlanId === u.id ? (
                                  <Loader2 className="h-3.5 w-3.5 text-[#0d6e5a] animate-spin" />
                                ) : (
                                  <select
                                    value={u.plan}
                                    onChange={e => handleUpdatePlan(u.id, e.target.value as any)}
                                    className="bg-white text-slate-800 border border-slate-200 rounded-lg px-2 py-1 text-[10px] font-bold focus:outline-none focus:border-[#0d6e5a] cursor-pointer shadow-sm"
                                  >
                                    <option value="free">Free Tier</option>
                                    <option value="premium">Premium Pro</option>
                                    <option value="promax">Pro Max</option>
                                  </select>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setDeleteTargetUser({ id: u.id, email: u.email })}
                                  disabled={deletingUserId === u.id}
                                  title="Permanently Delete User"
                                  className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer border border-transparent hover:border-rose-200"
                                >
                                  {deletingUserId === u.id ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-500" />
                                  ) : (
                                    <Trash2 className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ══ TAB: TICKETS ══ */}
          {activeTab === "tickets" && (
            <div className="space-y-4 animate-in fade-in duration-200 max-w-7xl mx-auto">
              <div>
                <h1 className="text-xl font-black text-slate-900">Support Tickets</h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  {pendingTickets > 0
                    ? `${pendingTickets} ticket${pendingTickets !== 1 ? "s" : ""} awaiting reply.`
                    : "All tickets have been addressed."}
                </p>
              </div>

              {ticketsLoading ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-5 space-y-3">
                    {[0,1,2,3].map(i => (
                      <div key={i} className="admin-card p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="skeleton h-3 w-36" />
                          <div className="skeleton h-4 w-14 rounded-full" />
                        </div>
                        <div className="skeleton h-2.5 w-full" />
                        <div className="skeleton h-2.5 w-3/4" />
                      </div>
                    ))}
                  </div>
                  <div className="lg:col-span-7">
                    <div className="admin-card p-6 space-y-4">
                      <div className="skeleton h-5 w-48" />
                      <div className="skeleton h-24 w-full rounded-xl" />
                    </div>
                  </div>
                </div>
              ) : tickets.length === 0 ? (
                <div className="admin-card flex flex-col items-center justify-center py-20 text-center">
                  <Inbox className="h-12 w-12 text-slate-300 mb-4" />
                  <p className="text-base font-bold text-slate-700">No support tickets</p>
                  <p className="text-xs text-slate-500 mt-1">User-submitted tickets will appear here.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Ticket list */}
                  <div className="lg:col-span-5 space-y-3">
                    <div className="flex bg-white border border-slate-200 p-1 rounded-xl gap-1 shadow-sm">
                      {(["all", "pending", "replied"] as const).map(f => (
                        <button
                          key={f}
                          onClick={() => setTicketFilter(f)}
                          className={`flex-1 py-2 text-[10px] font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer ${
                            ticketFilter === f ? "bg-[#0d6e5a] text-white shadow-sm" : "text-slate-500 hover:text-slate-900 hover:bg-slate-50"
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-2 max-h-[calc(100vh-300px)] lg:max-h-[calc(100vh-280px)] overflow-y-auto pr-0.5">
                      {filteredTickets.map(ticket => (
                        <button
                          key={ticket.id}
                          onClick={() => { setSelectedTicket(ticket); setReplyText(""); }}
                          className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer ${
                            selectedTicket?.id === ticket.id
                              ? "bg-teal-50 border-[#0d6e5a] shadow-sm"
                              : "bg-white border-slate-200 hover:border-slate-300 hover:shadow-sm"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="text-[11px] text-slate-600 font-bold truncate max-w-[160px]">{ticket.userEmail}</span>
                            <span className={`text-[8px] font-bold px-2 py-0.5 rounded-full border ${
                              ticket.status === "replied"
                                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                                : "bg-amber-50 border-amber-200 text-amber-700"
                            }`}>
                              {ticket.status === "replied" ? "✓ Replied" : "● Pending"}
                            </span>
                          </div>
                          <p className="text-xs text-slate-700 font-medium line-clamp-2 leading-relaxed">{ticket.message}</p>
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mt-2 font-semibold">
                            <Clock className="h-3 w-3" />
                            {new Date(ticket.createdAt).toLocaleDateString()} · {new Date(ticket.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Ticket detail */}
                  <div className="lg:col-span-7">
                    {selectedTicket ? (
                      <div className="admin-card p-5 sm:p-6 space-y-5">
                        <div className="flex items-start justify-between pb-4 border-b border-slate-100 gap-4">
                          <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-full bg-[#0d6e5a]/10 flex items-center justify-center text-[#0d6e5a] font-black text-sm shrink-0">
                              {selectedTicket.userEmail[0]?.toUpperCase()}
                            </div>
                            <div>
                              <p className="text-sm font-extrabold text-slate-900">{selectedTicket.userEmail}</p>
                              <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-500 font-semibold">
                                <span className="capitalize">Tier: {selectedTicket.userPlan}</span>
                                <span>·</span>
                                <span>Credits: {selectedTicket.userCredits}</span>
                              </div>
                            </div>
                          </div>
                          <button
                            onClick={() => setShowDeleteTicketModal(true)}
                            className="flex items-center gap-1.5 text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-3 py-1.5 rounded-lg transition-colors cursor-pointer shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Delete</span>
                          </button>
                        </div>

                        <div>
                          <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest mb-2">User Message</p>
                          <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl text-sm text-slate-800 leading-relaxed font-medium">
                            {selectedTicket.message}
                          </div>
                        </div>

                        {selectedTicket.reply && (
                          <div>
                            <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest mb-2">Your Reply</p>
                            <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-xl text-sm text-emerald-900 leading-relaxed font-medium">
                              {selectedTicket.reply}
                            </div>
                          </div>
                        )}

                        <form onSubmit={handleReply} className="space-y-3 pt-4 border-t border-slate-100">
                          <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest">
                            {selectedTicket.reply ? "Update Reply" : "Compose Reply"}
                          </p>
                          <textarea
                            rows={4}
                            value={replyText}
                            onChange={e => setReplyText(e.target.value)}
                            placeholder="Type your response to the user..."
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-sm text-slate-900 placeholder-slate-400 outline-none focus:bg-white focus:border-[#0d6e5a] resize-none transition-colors"
                          />
                          <button
                            type="submit"
                            disabled={submittingReply || !replyText.trim()}
                            className="w-full h-11 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 transition-all disabled:opacity-50 bg-[#0d6e5a] hover:bg-[#094d3f] shadow-sm cursor-pointer"
                          >
                            {submittingReply ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                            {submittingReply ? "Sending..." : "Send Reply"}
                          </button>
                        </form>
                      </div>
                    ) : (
                      <div className="admin-card h-64 flex items-center justify-center text-center p-10">
                        <div>
                          <MessageSquare className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                          <p className="text-sm font-bold text-slate-600">Select a ticket to reply</p>
                          <p className="text-xs text-slate-400 mt-1">Choose from the list on the left</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ══ TAB: FEEDBACK ══ */}
          {activeTab === "feedback" && (
            <div className="space-y-4 animate-in fade-in duration-200 max-w-7xl mx-auto">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-black text-slate-900">Feedback Inbox</h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {feedbackMessages.length} message{feedbackMessages.length !== 1 ? "s" : ""} from users.
                  </p>
                </div>
                <button
                  onClick={() => loadFeedback()}
                  className="self-start sm:self-auto flex items-center gap-2 text-xs font-bold text-[#0d6e5a] hover:text-[#094d3f] border border-teal-200 hover:bg-teal-50 px-3.5 py-2 rounded-xl transition-colors cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </button>
              </div>

              {feedbackLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {[0,1,2,3,4,5].map(i => (
                    <div key={i} className="admin-card p-4 space-y-3">
                      <div className="skeleton h-3.5 w-20" />
                      <div className="skeleton h-2.5 w-28" />
                      <div className="skeleton h-16 w-full" />
                    </div>
                  ))}
                </div>
              ) : feedbackMessages.length === 0 ? (
                <div className="admin-card flex flex-col items-center justify-center py-20 text-center">
                  <Inbox className="h-12 w-12 text-slate-300 mb-4" />
                  <p className="text-base font-bold text-slate-700">No feedback yet</p>
                  <p className="text-xs text-slate-500 mt-1">User comments and suggestions will appear here.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {feedbackMessages.map(fb => {
                    const typeColors: Record<string, string> = {
                      bug: "bg-rose-50 border-rose-200 text-rose-700",
                      feature: "bg-amber-50 border-amber-200 text-amber-700",
                      improvement: "bg-yellow-50 border-yellow-200 text-yellow-700",
                      general: "bg-sky-50 border-sky-200 text-sky-700",
                    };
                    const typeLabel: Record<string, string> = {
                      bug: "🐛 Bug Report",
                      feature: "✨ Feature",
                      improvement: "💡 Improvement",
                      general: "💬 General",
                    };
                    return (
                      <div key={fb.id} className="admin-card p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-slate-900">{fb.name || "Anonymous"}</p>
                            <p className="text-[10px] text-slate-500 font-mono">{fb.email || "—"}</p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${typeColors[fb.type] || typeColors.general}`}>
                              {typeLabel[fb.type] || typeLabel.general}
                            </span>
                            <button
                              onClick={() => setDeleteTargetFeedbackId(fb.id)}
                              disabled={deletingFeedbackId === fb.id}
                              className="h-6 w-6 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              {deletingFeedbackId === fb.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed line-clamp-4 font-medium">{fb.message}</p>
                        <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[10px] text-slate-400 font-semibold">
                          <span>{new Date(fb.createdAt).toLocaleDateString()}</span>
                          <span>{new Date(fb.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: BROADCAST NOTIFICATIONS */}
          {activeTab === "broadcasts" && (
            <div className="space-y-6 animate-in fade-in duration-200 max-w-7xl mx-auto">
              {/* Header and Action Button */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 p-5 rounded-2xl shadow-sm">
                <div>
                  <div className="flex items-center gap-2">
                    <Radio className="h-5 w-5 text-[#0d6e5a]" />
                    <h2 className="text-base font-black text-slate-900">User Broadcast Center</h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Send dynamic announcements, offer banners, discounts &amp; updates directly to all active users&apos; notification bell.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreatingBroadcast(!isCreatingBroadcast)}
                  className="bg-[#0d6e5a] hover:bg-[#094d3f] text-white font-bold h-9 text-xs rounded-xl px-4 flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors"
                >
                  {isCreatingBroadcast ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  <span>{isCreatingBroadcast ? "Close Composer" : "New Broadcast"}</span>
                </button>
              </div>

              {/* Composer Box (Live Preview & Settings) */}
              {isCreatingBroadcast && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 bg-white border border-slate-200 p-6 rounded-2xl shadow-sm animate-in fade-in slide-in-from-top-2 duration-200">
                  {/* Left Column: Form Controls */}
                  <form onSubmit={handleCreateBroadcast} className="space-y-4">
                    <div className="border-b border-slate-100 pb-3">
                      <span className="text-xs font-black uppercase text-[#0d6e5a] tracking-wider">
                        Compose Announcement
                      </span>
                      <p className="text-[11px] text-slate-500">
                        Select message style and customize the text shown to users.
                      </p>
                    </div>

                    {/* Category Selector */}
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-700">Notification Category</label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {(
                          [
                            { id: "offer", label: "Special Offer", icon: Tag, color: "border-amber-400 bg-amber-50/70 text-amber-900" },
                            { id: "update", label: "Update / Feature", icon: Zap, color: "border-teal-400 bg-teal-50/70 text-[#087F6E]" },
                            { id: "alert", label: "Important Alert", icon: AlertCircle, color: "border-rose-400 bg-rose-50/70 text-rose-900" },
                            { id: "general", label: "General News", icon: Radio, color: "border-slate-300 bg-slate-50 text-slate-800" },
                          ] as const
                        ).map((cat) => {
                          const IconComp = cat.icon;
                          const isSelected = bcCategory === cat.id;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => {
                                setBcCategory(cat.id);
                                if (cat.id === "offer" && !bcTag) setBcTag("LIMITED OFFER");
                                if (cat.id === "update" && !bcTag) setBcTag("NEW FEATURE");
                                if (cat.id === "alert" && !bcTag) setBcTag("NOTICE");
                              }}
                              className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1.5 ${
                                isSelected ? `${cat.color} ring-2 ring-[#0d6e5a]/30 shadow-xs` : "border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
                              }`}
                            >
                              <IconComp className="h-4 w-4" />
                              <span className="text-[10px] font-bold leading-tight">{cat.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Title */}
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-700">Headline / Title *</label>
                      <input
                        required
                        placeholder="e.g. Weekend Flash Sale: 40% Off Pro Max!"
                        value={bcTitle}
                        onChange={(e) => setBcTitle(e.target.value)}
                        className="w-full h-9 px-3 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0d6e5a]/20 focus:border-[#0d6e5a]"
                      />
                    </div>

                    {/* Message Body */}
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-700">Message Description *</label>
                      <textarea
                        required
                        rows={3}
                        placeholder="e.g. Upgrade now to unlock unlimited AI optimizations, ATS tailoring, and priority exports before Monday."
                        value={bcMessage}
                        onChange={(e) => setBcMessage(e.target.value)}
                        className="w-full p-3 text-xs border border-slate-200 rounded-xl resize-none focus:outline-none focus:ring-2 focus:ring-[#0d6e5a]/20 focus:border-[#0d6e5a]"
                      />
                    </div>

                    {/* Badge Tag & Highlight Number */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-700">Badge Tag (Optional)</label>
                        <input
                          placeholder="e.g. 50% OFF, v2.5, NEW"
                          value={bcTag}
                          onChange={(e) => setBcTag(e.target.value)}
                          className="w-full h-9 px-3 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0d6e5a]/20 focus:border-[#0d6e5a]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-700">Highlight Number (Optional)</label>
                        <input
                          placeholder="e.g. 40%, 20+ Resumes"
                          value={bcHighlightNumber}
                          onChange={(e) => setBcHighlightNumber(e.target.value)}
                          className="w-full h-9 px-3 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0d6e5a]/20 focus:border-[#0d6e5a]"
                        />
                      </div>
                    </div>

                    {/* Action Button Link */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-700">Button Text (Optional)</label>
                        <input
                          placeholder="e.g. Claim Discount"
                          value={bcActionText}
                          onChange={(e) => setBcActionText(e.target.value)}
                          className="w-full h-9 px-3 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0d6e5a]/20 focus:border-[#0d6e5a]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-700">Button Link (Optional)</label>
                        <input
                          placeholder="e.g. /dashboard/pricing"
                          value={bcActionHref}
                          onChange={(e) => setBcActionHref(e.target.value)}
                          className="w-full h-9 px-3 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0d6e5a]/20 focus:border-[#0d6e5a]"
                        />
                      </div>
                    </div>

                    {/* Submit Button */}
                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={submittingBroadcast}
                        className="w-full bg-[#0d6e5a] hover:bg-[#094d3f] text-white font-bold h-10 text-xs rounded-xl flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {submittingBroadcast ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Send className="h-4 w-4" />
                        )}
                        <span>Publish Broadcast to All Users</span>
                      </button>
                    </div>
                  </form>

                  {/* Right Column: Live User Preview */}
                  <div className="space-y-4 bg-slate-50/70 p-5 rounded-2xl border border-slate-200/90 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                        <span className="text-xs font-black text-slate-800">Live User Notification Preview</span>
                        <span className="text-[10px] bg-white border border-slate-200 px-2 py-0.5 rounded-full font-bold text-slate-500">
                          Bell Popup Preview
                        </span>
                      </div>

                      {/* Mock Card */}
                      <div className="mt-4 p-4 rounded-xl border bg-white shadow-sm space-y-2 relative">
                        <div className={`p-3 rounded-xl border transition-all ${
                          bcCategory === "offer"
                            ? "bg-gradient-to-br from-amber-50/90 via-orange-50/50 to-amber-50/40 border-amber-300/80"
                            : bcCategory === "update"
                            ? "bg-gradient-to-br from-teal-50/90 via-emerald-50/40 to-teal-50/30 border-teal-300/80"
                            : bcCategory === "alert"
                            ? "bg-rose-50/70 border-rose-200/80 text-rose-950"
                            : "bg-slate-50 border-slate-200 text-slate-900"
                        }`}>
                          <div className="flex items-start gap-2.5">
                            <div className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                              bcCategory === "offer"
                                ? "bg-amber-100 text-amber-800"
                                : bcCategory === "update"
                                ? "bg-[#087F6E] text-white"
                                : bcCategory === "alert"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-slate-200 text-slate-700"
                            }`}>
                              {bcCategory === "offer" ? (
                                <Tag className="h-3.5 w-3.5" />
                              ) : bcCategory === "update" ? (
                                <Zap className="h-3.5 w-3.5" />
                              ) : bcCategory === "alert" ? (
                                <AlertCircle className="h-3.5 w-3.5" />
                              ) : (
                                <Radio className="h-3.5 w-3.5" />
                              )}
                            </div>

                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {(bcTag || (bcCategory === "offer" ? "OFFER" : bcCategory === "update" ? "UPDATE" : "NEWS")) && (
                                  <span className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-md ${
                                    bcCategory === "offer"
                                      ? "bg-amber-200/80 text-amber-900"
                                      : bcCategory === "update"
                                      ? "bg-teal-100 text-[#087F6E]"
                                      : "bg-slate-200 text-slate-800"
                                  }`}>
                                    {bcTag || (bcCategory === "offer" ? "OFFER" : bcCategory === "update" ? "UPDATE" : "NEWS")}
                                  </span>
                                )}
                                {bcHighlightNumber && (
                                  <span className="text-[10px] font-black text-rose-600 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded-md">
                                    {bcHighlightNumber}
                                  </span>
                                )}
                                <span className="text-[9px] text-slate-400 font-semibold ml-auto">
                                  Just now
                                </span>
                              </div>

                              <div className="text-xs font-black text-slate-900 leading-snug">
                                {bcTitle || "Announcement Title"}
                              </div>

                              <p className="text-[11px] text-slate-600 leading-relaxed font-normal">
                                {bcMessage || "Your announcement message will look like this inside every user's notification dropdown."}
                              </p>

                              {(bcActionText || bcActionHref) && (
                                <div className="pt-1">
                                  <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-md shadow-2xs ${
                                    bcCategory === "offer"
                                      ? "bg-amber-600 text-white"
                                      : bcCategory === "update"
                                      ? "bg-[#087F6E] text-white"
                                      : "bg-slate-900 text-white"
                                  }`}>
                                    <span>{bcActionText || "Learn More"}</span>
                                    <ArrowRight className="h-3 w-3" />
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <p className="text-[10px] text-slate-400 leading-relaxed mt-4 italic">
                      Tip: Offer messages get prominent amber/gold styling with action buttons. Update messages get vivid teal accents.
                    </p>
                  </div>
                </div>
              )}

              {/* Active Broadcasts History List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase text-slate-700 tracking-wider">
                    Published Broadcasts ({broadcasts.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => loadBroadcasts()}
                    className="text-[10px] font-bold text-[#0d6e5a] hover:text-[#094d3f] border border-teal-200 hover:bg-teal-50 px-3 py-1 rounded-lg transition-colors cursor-pointer"
                  >
                    Refresh
                  </button>
                </div>

                {broadcastsLoading ? (
                  <div className="p-8 text-center text-xs text-slate-500 bg-white border border-slate-200 rounded-2xl">
                    <Loader2 className="h-5 w-5 animate-spin mx-auto text-[#0d6e5a] mb-2" />
                    <span>Loading active broadcasts...</span>
                  </div>
                ) : broadcasts.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-center border border-dashed border-slate-200 bg-white rounded-2xl shadow-sm">
                    <Radio className="h-10 w-10 text-slate-400 mb-3" />
                    <p className="text-sm font-bold text-slate-700">No active broadcasts</p>
                    <p className="text-xs text-slate-500 mt-1 max-w-sm">
                      Click &ldquo;New Broadcast&rdquo; above to publish an offer, product update, or message to all users.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {broadcasts.map((bc) => {
                      const isOffer = bc.category === "offer";
                      const isUpdate = bc.category === "update";
                      const isAlert = bc.category === "alert";

                      return (
                        <div
                          key={bc.id}
                          className={`p-4 rounded-2xl border transition-all bg-white relative space-y-3 shadow-xs hover:border-slate-300 ${
                            isOffer
                              ? "border-amber-200"
                              : isUpdate
                              ? "border-teal-200"
                              : "border-slate-200"
                          }`}
                        >
                          {/* Delete Broadcast Button */}
                          <button
                            type="button"
                            onClick={() => setDeleteTargetBroadcastId(bc.id)}
                            className="absolute top-3 right-3 text-slate-400 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Delete Broadcast"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>

                          <div className="flex items-center gap-2 pr-6">
                            <span
                              className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md ${
                                isOffer
                                  ? "bg-amber-100 text-amber-800 border border-amber-200"
                                  : isUpdate
                                  ? "bg-teal-100 text-[#087F6E] border border-teal-200"
                                  : isAlert
                                  ? "bg-rose-100 text-rose-800 border border-rose-200"
                                  : "bg-slate-100 text-slate-800 border border-slate-200"
                              }`}
                            >
                              {bc.category}
                            </span>
                            {bc.tag && (
                              <span className="text-[9px] font-bold bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded border border-slate-200">
                                {bc.tag}
                              </span>
                            )}
                            {bc.highlightNumber && (
                              <span className="text-[9px] font-black bg-rose-50 text-rose-600 px-1.5 py-0.5 rounded border border-rose-200">
                                {bc.highlightNumber}
                              </span>
                            )}
                          </div>

                          <div>
                            <h4 className="text-sm font-extrabold text-slate-900 leading-snug line-clamp-1">
                              {bc.title}
                            </h4>
                            <p className="text-xs text-slate-600 mt-1 line-clamp-3 leading-relaxed">
                              {bc.message}
                            </p>
                          </div>

                          {bc.actionText && (
                            <div className="pt-1">
                              <span className="text-[11px] font-bold text-[#0d6e5a] bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                                <span>{bc.actionText}</span>
                                {bc.actionHref && <span className="text-[10px] text-slate-400">({bc.actionHref})</span>}
                              </span>
                            </div>
                          )}

                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
                            <span>{new Date(bc.createdAt || Date.now()).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
                            <span className="flex items-center gap-1 text-emerald-600 font-bold">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              Active for users
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

        </main>
      </div>

      {/* CENTERED DELETE USER MODAL (Like in History) */}
      {deleteTargetUser && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-slate-200 p-6 rounded-2xl space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150 select-none">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-red-500 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm">Delete User Account</h3>
                <p className="text-xs text-slate-500 mt-0.5">Are you sure you want to permanently delete this user account?</p>
              </div>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs text-slate-700">
              <span className="font-bold text-slate-900 block truncate">{deleteTargetUser.email}</span>
            </div>

            <p className="text-[11px] text-red-600 font-medium">
              This action cannot be undone and will permanently remove their account from both Supabase Auth and Database.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTargetUser(null)}
                className="text-slate-600 hover:text-slate-900 text-xs font-semibold px-4 h-9 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => executeDeleteUser(deleteTargetUser.id, deleteTargetUser.email)}
                className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-4 h-9 rounded-xl shadow-sm transition-colors cursor-pointer"
              >
                Delete User
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CENTERED DELETE TICKET MODAL */}
      {showDeleteTicketModal && selectedTicket && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-slate-200 p-6 rounded-2xl space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150 select-none">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-red-500 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm">Delete Support Ticket</h3>
                <p className="text-xs text-slate-500 mt-0.5">Are you sure you want to permanently delete this ticket?</p>
              </div>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs text-slate-700 space-y-1">
              <span className="font-bold text-slate-900 block truncate">{selectedTicket.userEmail}</span>
              <p className="text-[11px] text-slate-600 line-clamp-2">{selectedTicket.message}</p>
            </div>

            <p className="text-[11px] text-red-600 font-medium">
              This action cannot be undone and will permanently remove this ticket.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteTicketModal(false)}
                className="text-slate-600 hover:text-slate-900 text-xs font-semibold px-4 h-9 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeDeleteTicket}
                className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-4 h-9 rounded-xl shadow-sm transition-colors cursor-pointer"
              >
                Delete Ticket
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CENTERED DELETE FEEDBACK MODAL */}
      {deleteTargetFeedbackId && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-slate-200 p-6 rounded-2xl space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150 select-none">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-red-500 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm">Delete Feedback</h3>
                <p className="text-xs text-slate-500 mt-0.5">Are you sure you want to delete this feedback message?</p>
              </div>
            </div>

            <p className="text-[11px] text-red-600 font-medium">
              This action will permanently delete this feedback entry.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTargetFeedbackId(null)}
                className="text-slate-600 hover:text-slate-900 text-xs font-semibold px-4 h-9 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => executeDeleteFeedback(deleteTargetFeedbackId)}
                className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-4 h-9 rounded-xl shadow-sm transition-colors cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CENTERED DELETE BROADCAST MODAL */}
      {deleteTargetBroadcastId && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-slate-200 p-6 rounded-2xl space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150 select-none">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-red-500 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm">Delete Broadcast Announcement</h3>
                <p className="text-xs text-slate-500 mt-0.5">Are you sure you want to remove this broadcast from users&apos; notification bells?</p>
              </div>
            </div>

            <p className="text-[11px] text-red-600 font-medium">
              This action will remove the broadcast notification for all users.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTargetBroadcastId(null)}
                className="text-slate-600 hover:text-slate-900 text-xs font-semibold px-4 h-9 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = deleteTargetBroadcastId;
                  setDeleteTargetBroadcastId(null);
                  if (id) executeDeleteBroadcast(id);
                }}
                className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-4 h-9 rounded-xl shadow-sm transition-colors cursor-pointer"
              >
                Delete Broadcast
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
