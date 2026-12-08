import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, FileText, Mail } from "lucide-react";

export const metadata: Metadata = {
  title: "Refund & Cancellation Policy — RoleFuse",
  description:
    "Official RoleFuse Refund and Cancellation Policy covering digital AI resume optimization plans, billing, duplicate charges, and support contact.",
  alternates: {
    canonical: "/refund-policy",
  },
};

export default function RefundPolicyPage() {
  return (
    <div className="min-h-screen bg-white text-[#111827] flex flex-col antialiased">
      <main className="flex-1 max-w-3xl mx-auto w-full px-4 sm:px-6 py-12 md:py-16">
        <Link
          href="/"
          className="inline-flex items-center text-xs font-bold text-slate-500 hover:text-teal-600 mb-8 transition-colors"
        >
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          Return to Home
        </Link>

        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 bg-teal-50 rounded-xl flex items-center justify-center border border-teal-200">
              <FileText className="h-5 w-5 text-teal-600" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Refund &amp; Cancellation Policy
            </h1>
          </div>

          <p className="text-xs text-slate-500">Last updated: December 8, 2026</p>

          <div className="w-full border-t border-slate-200" />

          <div className="space-y-4 text-sm text-slate-600 leading-relaxed font-medium">
            <h2 className="text-base font-bold text-slate-900 pt-2">
              1. Digital Services &amp; Instant Access
            </h2>
            <p>
              RoleFuse provides digital AI-powered resume optimization, ATS match scoring, and career tools. Upon completing a purchase or plan upgrade, credits and plan features are provisioned immediately to your account.
            </p>

            <h2 className="text-base font-bold text-slate-900 pt-2">
              2. Non-Refundable Policy
            </h2>
            <p>
              All payments, plan upgrades (including Premium Pro and Pro Max), and plan switches are final and strictly non-refundable once access or credits have been granted to your account, as disclosed on the Pricing page prior to checkout.
            </p>

            <h2 className="text-base font-bold text-slate-900 pt-2">
              3. Cancellations &amp; Plan Changes
            </h2>
            <p>
              You may switch plans or downgrade to the Free Career Tier at any time from your account. Paid access remains active for the duration of your purchased billing cycle without automatic renewals on one-time passes, and no partial or prorated refunds are issued for unused time or credits.
            </p>

            <h2 className="text-base font-bold text-slate-900 pt-2">
              4. Duplicate Charges &amp; Billing Exceptions
            </h2>
            <p>
              If you were charged twice due to a payment gateway error, experienced a failed credit allocation after a confirmed debit, or suspect an unauthorized transaction, please notify us within 7 calendar days of the transaction date with your Razorpay payment ID and registered account email so we can investigate and resolve the issue.
            </p>

            <h2 className="text-base font-bold text-slate-900 pt-2">
              5. Contact Us
            </h2>
            <p>
              For any billing questions, payment verification requests, or refund exception inquiries under Section 4, please contact our support team directly:
            </p>
            <div className="pt-1">
              <a
                href="mailto:contact@rolefuse.in"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 hover:bg-teal-100/70 text-xs font-semibold transition-colors"
              >
                <Mail className="h-4 w-4 text-teal-600 shrink-0" />
                <span>contact@rolefuse.in</span>
              </a>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
