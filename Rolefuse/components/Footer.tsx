"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Mail, Sparkles, ShieldCheck } from "lucide-react";

export default function Footer() {
  const pathname = usePathname();

  if (pathname?.startsWith("/auth")) {
    return null;
  }

  const productLinks = [
    { label: "Resume Optimizer", href: "/dashboard" },
    { label: "ATS Checker", href: "/dashboard" },
    { label: "Resume Builder", href: "/dashboard/resumes" },
    { label: "LinkedIn Profile Optimizer", href: "/dashboard/linkedin-optimizer" },
    { label: "Cover Letter AI Studio", href: "/dashboard/cover-letter" },
    { label: "AI Mock Interview Coach", href: "/dashboard/mock-interview" },
    { label: "Job Tracker", href: "/dashboard/job-tracker" },
  ];

  const trustLinks = [
    { label: "Privacy policy", href: "/privacy" },
    { label: "Terms", href: "/terms" },
    { label: "Refund policy", href: "/refund-policy" },
    { label: "Support", href: "mailto:support@rolefuse.in", isExternal: true },
    { label: "Contact us", href: "mailto:contact@rolefuse.in", isExternal: true },
  ];

  const accountLinks = [
    { label: "Pricing & Plans", href: "/pricing" },
    { label: "Billing & Invoices", href: "/dashboard/billing" },
    { label: "Optimization History", href: "/dashboard/history" },
    { label: "Sign In", href: "/auth/login" },
  ];

  return (
    <footer className="w-full bg-white border-t border-slate-200 pt-10 sm:pt-12 md:pt-14 pb-28 sm:pb-12 md:pb-14 mt-auto text-slate-800 font-sans relative z-10">
      <div className="mx-auto max-w-[1536px] 2xl:max-w-[1680px] px-4 sm:px-8 lg:px-12">
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-6 sm:gap-8 md:gap-10 mb-8 sm:mb-10">
          
          {/* Brand & Mission Tagline */}
          <div className="col-span-2 sm:col-span-2 md:col-span-1 space-y-3.5">
            <div className="flex items-center gap-2 select-none">
              <img
                src="/logo.svg"
                alt="RoleFuse Logo"
                className="h-5 w-5 object-contain"
              />
              <span className="font-extrabold text-slate-900 text-lg tracking-tight leading-none">
                RoleFuse
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed font-medium max-w-sm">
              AI resume optimization for people who’d rather be interviewing than reformatting.
            </p>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700">
              <Sparkles className="h-3 w-3 text-slate-500" />
              <span>ATS Score Lift 57+ pts</span>
            </div>
          </div>

          {/* Product Column */}
          <div className="col-span-1 space-y-3">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
              Product
            </h4>
            <ul className="space-y-2 sm:space-y-2.5">
              {productLinks.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="text-xs text-slate-500 hover:text-slate-900 transition-colors font-medium inline-block py-0.5 sm:py-0"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Trust Column */}
          <div className="col-span-1 space-y-3">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
              Trust
            </h4>
            <ul className="space-y-2 sm:space-y-2.5">
              {trustLinks.map((item) => (
                <li key={item.label}>
                  {item.isExternal ? (
                    <a
                      href={item.href}
                      className="text-xs text-slate-500 hover:text-slate-900 transition-colors font-medium inline-flex items-center gap-1 py-0.5 sm:py-0"
                    >
                      <Mail className="h-3 w-3 text-slate-400" />
                      <span>{item.label}</span>
                    </a>
                  ) : (
                    <Link
                      href={item.href}
                      className="text-xs text-slate-500 hover:text-slate-900 transition-colors font-medium inline-block py-0.5 sm:py-0"
                    >
                      {item.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {/* Account & Pricing Column */}
          <div className="col-span-2 sm:col-span-2 md:col-span-1 space-y-3">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
              Account & Pricing
            </h4>
            <ul className="grid grid-cols-2 sm:grid-cols-1 gap-2 sm:gap-2.5">
              {accountLinks.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="text-xs text-slate-500 hover:text-slate-900 transition-colors font-medium inline-block py-0.5 sm:py-0"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom Bar: Copyright & Compliance */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 sm:pt-8 border-t border-slate-100">
          <p className="text-xs text-slate-500 font-medium text-center sm:text-left">
            © {new Date().getFullYear()} RoleFuse. All rights reserved.
          </p>
          <div className="flex items-center gap-3 sm:gap-4 text-xs text-slate-500 font-medium flex-wrap justify-center">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              100% Secure &amp; Private
            </span>
            <span className="hidden sm:inline">•</span>
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>All Systems Operational</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
