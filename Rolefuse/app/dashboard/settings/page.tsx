"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase/client";
import {
  Check,
  ChevronRight,
  FileText,
  Key,
  Mail,
  Settings,
  Sun,
  Trash2,
} from "lucide-react";

type SettingsTab = "appearance" | "signin" | "help" | "refund" | "danger";

const SUPPORT_EMAIL = "support@rolefuse.in";

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>("help");
  const [email, setEmail] = useState<string>("");
  const [providers, setProviders] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const tab = new URLSearchParams(window.location.search).get("tab");
      if (tab === "appearance" || tab === "signin" || tab === "help" || tab === "refund" || tab === "danger") {
        setActiveTab(tab);
      }
    }
    supabase.auth.getUser().then(({ data }: any) => {
      if (data?.user) {
        setEmail(data.user.email || "");
        const list =
          Array.isArray(data.user.app_metadata?.providers) && data.user.app_metadata.providers.length > 0
            ? data.user.app_metadata.providers
            : data.user.app_metadata?.provider
            ? [data.user.app_metadata.provider]
            : ["email"];
        setProviders(list);
      }
    });
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const providerLabel = providers
    .map((p) => {
      if (p === "google") return "Google";
      if (p === "linkedin_oidc") return "LinkedIn";
      return "Email";
    })
    .join(" · ");

  const tabs: Array<{
    id: SettingsTab;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    danger?: boolean;
  }> = [
    {
      id: "appearance",
      title: "Appearance",
      subtitle: "Light",
      icon: <Sun className="h-4 w-4" />,
    },
    {
      id: "signin",
      title: "Sign-in ways",
      subtitle: providerLabel || "Email · Google · LinkedIn",
      icon: <Key className="h-4 w-4" />,
    },
    {
      id: "help",
      title: "Help",
      subtitle: "Write to us",
      icon: <Mail className="h-4 w-4" />,
    },
    {
      id: "refund",
      title: "Refund policy",
      subtitle: "Billing & refunds",
      icon: <FileText className="h-4 w-4" />,
    },
    {
      id: "danger",
      title: "Danger zone",
      subtitle: "Delete your account",
      icon: <Trash2 className="h-4 w-4" />,
      danger: true,
    },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-gradient-to-r from-teal-50/70 via-white to-white px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-[#087F6E] shadow-xs">
            <Settings className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Settings</h1>
        </div>
        {email && (
          <div className="text-sm text-slate-600">
            Signed in as <strong className="text-slate-900">{email}</strong>
          </div>
        )}
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 md:grid-cols-[270px_1fr] gap-5 items-start">
        {/* Left Navigation Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-2 space-y-1">
          {tabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left transition-colors cursor-pointer ${
                  active
                    ? "bg-teal-50 text-[#065F53]"
                    : "hover:bg-slate-50 text-slate-800"
                }`}
              >
                <span
                  className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${
                    t.danger
                      ? "bg-red-50 text-red-600"
                      : active
                      ? "bg-white text-[#087F6E] border border-teal-200"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {t.icon}
                </span>
                <span className="flex-1 min-w-0">
                  <span
                    className={`block text-sm font-semibold ${
                      t.danger ? "text-red-700" : active ? "text-[#065F53]" : "text-slate-900"
                    }`}
                  >
                    {t.title}
                  </span>
                  <span className="block text-xs text-slate-500 truncate">
                    {t.subtitle}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
              </button>
            );
          })}
        </div>

        {/* Right Detail Panel */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          {activeTab === "help" && (
            <div className="space-y-5">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-teal-50 text-[#087F6E] flex items-center justify-center shrink-0">
                  <Mail className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Help</h2>
                  <p className="text-sm text-slate-500">
                    Something not working, or a question? Write to us.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-100">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="h-9 w-9 rounded-lg bg-slate-100 text-[#087F6E] flex items-center justify-center shrink-0 mt-0.5">
                    <Mail className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <a
                      href={`mailto:${SUPPORT_EMAIL}`}
                      className="text-sm font-semibold text-[#087F6E] hover:underline break-all"
                    >
                      {SUPPORT_EMAIL}
                    </a>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Write from the email of your account, and say what you were doing when it went wrong. A screenshot helps.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer shrink-0"
                >
                  {copied && <Check className="h-3.5 w-3.5 text-[#087F6E]" />}
                  {copied ? "Copied" : "Copy address"}
                </button>
              </div>
            </div>
          )}

          {activeTab === "appearance" && (
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-teal-50 text-[#087F6E] flex items-center justify-center shrink-0">
                  <Sun className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Appearance</h2>
                  <p className="text-sm text-slate-500">
                    RoleFuse uses a clean Light theme optimized for readability.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === "signin" && (
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-teal-50 text-[#087F6E] flex items-center justify-center shrink-0">
                  <Key className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Sign-in ways</h2>
                  <p className="text-sm text-slate-500">
                    Connected methods for <strong>{email || "your account"}</strong>: {providerLabel || "Email · Google · LinkedIn"}.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-2">
                    {[
                      { id: "email", label: "Email" },
                      { id: "google", label: "Google" },
                      { id: "linkedin_oidc", label: "LinkedIn" },
                    ].map((method) => {
                      const active = providers.includes(method.id);
                      return (
                        <span
                          key={method.id}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                            active
                              ? "bg-teal-50 text-[#065F53] border-teal-200"
                              : "bg-slate-50 text-slate-500 border-slate-200"
                          }`}
                        >
                          {active && <Check className="h-3.5 w-3.5 text-[#087F6E]" />}
                          {method.label}
                          {active ? " (Connected)" : ""}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "refund" && (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-teal-50 text-[#087F6E] flex items-center justify-center shrink-0">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Refund policy</h2>
                  <p className="text-sm text-slate-500">
                    Review RoleFuse&apos;s billing and refund terms, or write to{" "}
                    <a
                      href={`mailto:${SUPPORT_EMAIL}`}
                      className="font-semibold text-[#087F6E] hover:underline"
                    >
                      {SUPPORT_EMAIL}
                    </a>{" "}
                    with your payment details.
                  </p>
                </div>
              </div>
              <div className="pt-2">
                <Link
                  href="/refund-policy"
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800"
                >
                  View full Refund Policy
                </Link>
              </div>
            </div>
          )}

          {activeTab === "danger" && (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                  <Trash2 className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Danger zone</h2>
                  <p className="text-sm text-slate-500">
                    To permanently delete your account and all saved resumes, write to{" "}
                    <a
                      href={`mailto:${SUPPORT_EMAIL}?subject=Account%20Deletion%20Request`}
                      className="font-semibold text-[#087F6E] hover:underline"
                    >
                      {SUPPORT_EMAIL}
                    </a>{" "}
                    from your registered email address.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
