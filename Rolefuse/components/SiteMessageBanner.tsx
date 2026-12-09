"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useSiteMessageStore } from "@/store/useSiteMessageStore";

export default function SiteMessageBanner({ className = "" }: { className?: string }) {
  const { message, clearMessage } = useSiteMessageStore();

  if (!message) return null;

  const styles =
    message.type === "error"
      ? "bg-rose-50 border-rose-200 text-rose-800"
      : message.type === "success"
        ? "bg-teal-50 border-teal-200 text-teal-800"
        : "bg-slate-50 border-slate-200 text-slate-800";

  const Icon =
    message.type === "error"
      ? AlertCircle
      : message.type === "success"
        ? CheckCircle2
        : Info;

  return (
    <div
      role={message.type === "error" ? "alert" : "status"}
      aria-live="polite"
      className={`w-full rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm font-medium ${styles} ${className}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Icon className="h-4 w-4 shrink-0" />
        <span className="leading-snug">{message.text}</span>
      </div>
      <button
        type="button"
        onClick={clearMessage}
        aria-label="Dismiss message"
        className="p-1 rounded-md hover:bg-black/5 transition-colors shrink-0 cursor-pointer"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
