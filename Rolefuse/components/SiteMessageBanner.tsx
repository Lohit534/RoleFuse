"use client";

import React, { useEffect } from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { useSiteMessageStore } from "@/store/useSiteMessageStore";

export default function SiteMessageBanner({ className = "" }: { className?: string }) {
  const pathname = usePathname();
  const { message, clearMessage } = useSiteMessageStore();

  useEffect(() => {
    clearMessage();
  }, [pathname, clearMessage]);

  useEffect(() => {
    if (!message) return;
    const ms = message.type === "error" ? 6500 : 4500;
    const t = setTimeout(clearMessage, ms);
    return () => clearTimeout(t);
  }, [message, clearMessage]);

  if (!message) return null;

  const styles =
    message.type === "error"
      ? "bg-[#fef2f2] border-[#fecaca] text-[#991b1b]"
      : message.type === "success"
        ? "bg-[#e7f6ea] border-[#bbf7d0] text-[#166534]"
        : "bg-[#f8fafc] border-[#e2e8f0] text-[#0f172a]";

  return (
    <div
      role={message.type === "error" ? "alert" : "status"}
      aria-live="polite"
      className={`fixed top-[68px] right-4 sm:right-6 z-[9998] w-[calc(100%-2rem)] max-w-md rounded-xl border px-4 py-3 flex items-start justify-between gap-3 text-[13px] font-medium shadow-[0_10px_28px_-8px_rgba(15,23,42,0.16)] ${styles} ${className}`}
    >
      <span className="leading-snug break-words flex-1">{message.text}</span>
      <button
        type="button"
        onClick={clearMessage}
        aria-label="Dismiss message"
        className="p-0.5 rounded hover:bg-black/5 opacity-70 hover:opacity-100 transition-opacity shrink-0 cursor-pointer"
      >
        <X className="h-3.5 w-3.5" strokeWidth={2} />
      </button>
    </div>
  );
}
