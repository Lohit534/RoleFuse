"use client";

import React from "react";
import { usePathname } from "next/navigation";
import DashboardShell from "@/components/DashboardShell";

const SHELL_PREFIXES = [
  "/dashboard",
  "/products",
  "/ats-resume",
  "/resources",
  "/pricing",
];

/**
 * Keeps a SINGLE DashboardShell mounted across /dashboard, /products,
 * /ats-resume, /resources, and /pricing so the left sidebar and top
 * account navbar never unmount or flash during navigation.
 */
export default function AppShellGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "";
  const useShell = SHELL_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (!useShell) {
    return <>{children}</>;
  }

  return <DashboardShell>{children}</DashboardShell>;
}
