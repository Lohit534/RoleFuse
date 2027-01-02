"use client";

import React from "react";
import toast, { Toaster, ToastBar } from "react-hot-toast";
import { X } from "lucide-react";

export default function GlobalToaster() {
  return (
    <Toaster
      position="top-right"
      containerStyle={{
        top: 68,
        right: 16,
        left: 16,
        zIndex: 9999,
      }}
      toastOptions={{
        duration: 4500,
        style: {
          padding: "12px 14px",
          borderRadius: "12px",
          fontSize: "13px",
          fontWeight: 500,
          lineHeight: "1.4",
          boxShadow: "0 10px 28px -8px rgba(15, 23, 42, 0.16)",
          maxWidth: "420px",
          width: "100%",
          boxSizing: "border-box",
          overflow: "hidden",
          border: "1px solid #e2e8f0",
          background: "#f8fafc",
          color: "#0f172a",
        },
        success: {
          style: {
            background: "#e7f6ea",
            border: "1px solid #bbf7d0",
            color: "#166534",
          },
          iconTheme: {
            primary: "#166534",
            secondary: "#e7f6ea",
          },
        },
        error: {
          duration: 6000,
          style: {
            background: "#fef2f2",
            border: "1px solid #fecaca",
            color: "#991b1b",
          },
          iconTheme: {
            primary: "#dc2626",
            secondary: "#fef2f2",
          },
        },
      }}
    >
      {(t) => (
        <ToastBar toast={t}>
          {({ message }) => (
            <div className="flex items-start justify-between gap-3 w-full min-w-0 overflow-hidden">
              <div className="text-[13px] font-medium leading-snug whitespace-normal break-words [overflow-wrap:anywhere] min-w-0 flex-1">
                {message}
              </div>
              {t.type !== "loading" && (
                <button
                  type="button"
                  onClick={() => toast.dismiss(t.id)}
                  aria-label="Dismiss notification"
                  className="p-0.5 rounded hover:bg-black/5 opacity-70 hover:opacity-100 transition-opacity shrink-0 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={2} />
                </button>
              )}
            </div>
          )}
        </ToastBar>
      )}
    </Toaster>
  );
}
