import { getAdminClient } from "@/lib/supabase/admin";
import { isOwnerEmail } from "@/types";
import { PLAN_LIMITS, PlanId, PlanLimits } from "@/lib/plans";

export interface ResolvedUserPlan {
  planId: PlanId;
  isOwner: boolean;
  isFirst50: boolean;
  isExpired: boolean;
  activeUserId: string;
  creditRow: any | null;
  limits: PlanLimits;
}

export async function resolveUserPlan(user: {
  id: string;
  email?: string | null;
  app_metadata?: Record<string, any>;
  user_metadata?: Record<string, any>;
}): Promise<ResolvedUserPlan> {
  const isOwner =
    isOwnerEmail(user.email || undefined) ||
    user.app_metadata?.role === "admin" ||
    user.app_metadata?.role === "owner" ||
    user.user_metadata?.role === "admin" ||
    user.user_metadata?.role === "owner";

  if (isOwner) {
    return {
      planId: "promax",
      isOwner: true,
      isFirst50: false,
      isExpired: false,
      activeUserId: user.id,
      creditRow: null,
      limits: PLAN_LIMITS.promax,
    };
  }

  const admin = getAdminClient() as any;
  const now = new Date();
  const userEmail = (user.email || "").toLowerCase().trim();
  let activeUserId = user.id;

  if (userEmail) {
    try {
      const { data: existingUser } = await admin
        .from("User")
        .select("id")
        .eq("email", userEmail)
        .maybeSingle();
      if (existingUser?.id) {
        activeUserId = existingUser.id;
      }
    } catch {
      // Fallback to auth user.id
    }
  }

  let isFirst50 = false;
  try {
    const [{ data: first50Users }, { count: totalUsersCount }] = await Promise.all([
      admin.from("User").select("id").order("createdAt", { ascending: true }).limit(50),
      admin.from("User").select("id", { count: "exact", head: true }),
    ]);
    isFirst50 =
      (totalUsersCount !== null && totalUsersCount <= 50) ||
      (first50Users?.some((u: any) => u.id === activeUserId || u.id === user.id) ?? false);
  } catch {
    // Ignore early adopter lookup failures
  }

  let creditRow: any = null;
  try {
    const { data: creditRows } = await admin
      .from("Credit")
      .select("*")
      .or(`userId.eq.${activeUserId},userId.eq.${user.id}`)
      .limit(1);
    creditRow = creditRows?.[0] || null;
  } catch {
    creditRow = null;
  }

  let isPaidProMax = false;
  let isPaidPremium = false;
  let paymentValidUntil: Date | null = null;

  try {
    const { data: latestPayment } = await admin
      .from("PaymentLog")
      .select("*")
      .or(`userId.eq.${activeUserId},userId.eq.${user.id},email.eq.${userEmail}`)
      .in("planId", ["promax", "premium", "daypass"])
      .order("createdAt", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestPayment) {
      const payDate = new Date(latestPayment.createdAt);
      const isDayPass =
        latestPayment.planId === "daypass" ||
        latestPayment.billingCycle === "daypass_24h" ||
        latestPayment.billingCycle === "onetime";
      const isQuarterly = !isDayPass && (latestPayment.billingCycle === "quarterly" || latestPayment.billingCycle === "3months");
      const isYearly = !isDayPass && !isQuarterly && latestPayment.billingCycle === "yearly" && latestPayment.amount > 300;
      const durationMs = isDayPass
        ? 24 * 60 * 60 * 1000
        : isQuarterly
          ? 120 * 24 * 60 * 60 * 1000
          : isYearly
            ? 365 * 24 * 60 * 60 * 1000
            : 30 * 24 * 60 * 60 * 1000;
      paymentValidUntil = new Date(payDate.getTime() + durationMs);
      if (paymentValidUntil > now) {
        if (latestPayment.planId === "promax") isPaidProMax = true;
        if (latestPayment.planId === "premium" || latestPayment.planId === "daypass") isPaidPremium = true;
      }
    }
  } catch {
    // Ignore payment log lookup failure
  }

  const isAdminPromax = creditRow?.billingCycle === "admin_promax";
  const isAdminPremium = creditRow?.billingCycle === "admin_premium";
  const isAdminFree = creditRow?.billingCycle === "admin_free" || creditRow?.billingCycle === "free";

  if (isPaidProMax || isPaidPremium || isAdminPromax || isAdminFree) {
    isFirst50 = false;
  }

  const isRolloverCycle =
    typeof creditRow?.billingCycle === "string" && creditRow.billingCycle.startsWith("rollover:");
  const expiresAt = creditRow?.expiresAt ? new Date(creditRow.expiresAt) : paymentValidUntil;

  const isExpired = Boolean(
    !isAdminPromax &&
      !isAdminPremium &&
      (isRolloverCycle ||
        (expiresAt && now >= expiresAt) ||
        (paymentValidUntil && now >= paymentValidUntil))
  );

  const paidCredits = creditRow?.paidCredits ?? 0;

  let planId: PlanId = "free";
  if (isAdminFree || isExpired) {
    planId = "free";
  } else if (
    isPaidProMax ||
    isAdminPromax ||
    creditRow?.planId === "promax" ||
    (paidCredits >= 60 && paidCredits < 900000)
  ) {
    planId = "promax";
  } else if (
    paidCredits > 0 ||
    isFirst50 ||
    isAdminPremium ||
    isPaidPremium ||
    creditRow?.planId === "premium"
  ) {
    planId = "premium";
  }

  return {
    planId,
    isOwner: false,
    isFirst50: isFirst50 && planId !== "promax" && !isExpired,
    isExpired,
    activeUserId,
    creditRow,
    limits: PLAN_LIMITS[planId],
  };
}
