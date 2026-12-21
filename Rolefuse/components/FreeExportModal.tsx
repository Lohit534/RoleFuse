"use client";

import React, { useState } from "react";
import { Download, Loader2, ShieldCheck, X, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "react-hot-toast";
import { showSiteMessage } from "@/store/useSiteMessageStore";

interface FreeExportModalProps {
  isOpen: boolean;
  format: "pdf" | "docx";
  onClose: () => void;
  onDownloadWatermarked: () => Promise<void> | void;
  onDayPassUnlocked: () => Promise<void> | void;
  userEmail?: string;
}

function ensureRazorpayLoaded(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if ((window as any).Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean((window as any).Razorpay)));
      setTimeout(() => resolve(Boolean((window as any).Razorpay)), 2000);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean((window as any).Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function FreeExportModal({
  isOpen,
  format,
  onClose,
  onDownloadWatermarked,
  onDayPassUnlocked,
  userEmail,
}: FreeExportModalProps) {
  const [downloadingFree, setDownloadingFree] = useState(false);
  const [paying, setPaying] = useState(false);

  if (!isOpen) return null;

  const handleFreeDownload = async () => {
    setDownloadingFree(true);
    try {
      await onDownloadWatermarked();
      onClose();
    } finally {
      setDownloadingFree(false);
    }
  };

  const handlePayDayPass = async () => {
    setPaying(true);
    try {
      const loaded = await ensureRazorpayLoaded();
      if (!loaded) {
        toast.error("Payment gateway could not load. Please try again.");
        setPaying(false);
        return;
      }

      const orderRes = await fetch("/api/payment/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: "daypass", billingCycle: "onetime" }),
      });

      const orderData = await orderRes.json().catch(() => ({}));
      if (!orderRes.ok) {
        throw new Error(orderData?.error || "Could not start payment.");
      }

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
          try {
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
              const errData = await verifyRes.json().catch(() => ({}));
              throw new Error(errData?.error || "Payment verification failed.");
            }

            const verifyData = await verifyRes.json().catch(() => ({}));
            if (typeof window !== "undefined") {
              window.dispatchEvent(
                new CustomEvent("credits-updated", {
                  detail: {
                    creditsRemaining: typeof verifyData.paidCredits === "number" ? verifyData.paidCredits : 5,
                  },
                })
              );
            }
            const successMsg = `Payment successful! 24-Hour Day Pass activated with ${verifyData.paidCredits ?? 5} credits and watermark-free exports.`;
            showSiteMessage("success", successMsg);
            toast.success(successMsg);
            onClose();
            await onDayPassUnlocked();
          } catch (err: any) {
            toast.error(err?.message || "Payment verification failed.");
          } finally {
            setPaying(false);
          }
        },
        modal: {
          ondismiss: () => setPaying(false),
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.on("payment.failed", (resp: any) => {
        toast.error(resp?.error?.description || "Payment failed.");
        setPaying(false);
      });
      rzp.open();
    } catch (err: any) {
      toast.error(err?.message || "Unable to initiate ₹10 Day Pass checkout.");
      setPaying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl p-5 sm:p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
              Download Resume ({format.toUpperCase()})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Download with watermark for free, or unlock a 24-hour pass for ₹10.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Option 1: Pay ₹10 (Recommended) */}
        <div className="rounded-xl border-2 border-[#087F6E] bg-teal-50/40 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#087F6E] flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              24-Hour Day Pass (One-Time)
            </span>
            <span className="text-sm font-black text-slate-900">INR ₹10</span>
          </div>
          <ul className="text-[11px] text-slate-700 space-y-1">
            <li className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#087F6E] shrink-0" />
              <span>Clean {format.toUpperCase()} download with <strong>no watermark</strong></span>
            </li>
            <li className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#087F6E] shrink-0" />
              <span>Includes <strong>5 AI optimization credits</strong> valid for 24 hours</span>
            </li>
          </ul>
          <Button
            type="button"
            onClick={handlePayDayPass}
            disabled={paying || downloadingFree}
            className="w-full h-9 bg-[#087F6E] hover:bg-[#065F53] text-white text-xs font-bold rounded-lg cursor-pointer"
          >
            {paying ? (
              <>
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                Opening Razorpay...
              </>
            ) : (
              <span>Pay ₹10 &amp; Download (No Watermark)</span>
            )}
          </Button>
        </div>

        {/* Option 2: Free Download with Watermark */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <p className="text-xs font-bold text-slate-800">Free Watermarked {format.toUpperCase()}</p>
            <p className="text-[11px] text-slate-500">Includes RoleFuse AI watermark at top</p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={handleFreeDownload}
            disabled={downloadingFree || paying}
            className="h-8 px-3.5 text-xs font-bold border-slate-300 text-slate-700 hover:bg-white rounded-lg cursor-pointer shrink-0"
          >
            {downloadingFree ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <>
                <Download className="h-3.5 w-3.5 mr-1" />
                Download
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
