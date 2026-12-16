"use client";

import React, { useEffect } from "react";
import { usePathname } from "next/navigation";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useSiteMessageStore } from "@/store/useSiteMessageStore";

export default function SiteMessageBanner({ className = "" }: { className?: string }) {
  const pathname = usePathname();
  const { message, clearMessage } = useSiteMessageStore();

  useEffect(() => {
    clearMessage();
  }, [pathname, clearMessage]);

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
      className={`w-full rounded-lg border px-3 py-2 flex items-start sm:items-center justify-between gap-2 text-[11px] sm:text-xs font-medium ${styles} ${className}`}
    >
      <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
        <Icon className="h-3.5 w-3.5 shrink-0 mt-0.5 sm:mt-0" />
        <span className="leading-snug break-words">{message.text}</span>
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
