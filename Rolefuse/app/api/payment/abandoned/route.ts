import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { sendAbandonedCheckoutEmail } from "@/lib/email";
import { isOwnerEmail } from "@/types";
import { logger } from "@/lib/logger";

// In-memory 5-minute rate limit map per email+plan so retries/upgrades aren't blocked for 24h
const abandonedEmailCooldown = new Map<string, number>();
const COOLDOWN_MS = 5 * 60 * 1000;

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();

    const body = await request.json().catch(() => ({}));
    const { planId, billingCycle, price, email: fallbackEmail, name: fallbackName } = body;

    const targetEmail = (user?.email || fallbackEmail || "").toLowerCase().trim();
    if (!targetEmail) {
      return NextResponse.json({ error: "User email required" }, { status: 400 });
    }

    const cooldownKey = `${targetEmail}::${planId || "default"}`;
    const lastSent = abandonedEmailCooldown.get(cooldownKey);
    const now = Date.now();
    if (lastSent && now - lastSent < COOLDOWN_MS) {
      return NextResponse.json({
        success: true,
        message: "Cooldown active; recovery email already sent recently.",
      });
    }

    // Only skip if user already has the exact same or higher active paid plan (and is not owner testing)
    if (user?.id && !isOwnerEmail(targetEmail)) {
      try {
        const admin = getAdminClient() as any;
        const { data: credit } = await admin
          .from("Credit")
          .select("paidCredits, expiresAt, billingCycle")
          .eq("userId", user.id)
          .maybeSingle();

        if (credit && credit.paidCredits > 0) {
          const isNotExpired = !credit.expiresAt || new Date(credit.expiresAt) > new Date();
          const alreadyOnProMax = credit.paidCredits >= 60;
          const alreadyOnSamePlan = planId === "premium" && credit.paidCredits >= 20;
          if (isNotExpired && (alreadyOnProMax || alreadyOnSamePlan)) {
            return NextResponse.json({
              success: true,
              message: "User already has active paid credits for this tier.",
            });
          }
        }
      } catch (err: any) {
        logger.warn("[payment/abandoned] Credit check warning:", err?.message);
      }
    }

    const planName =
      planId === "daypass"
        ? "24-Hour Day Pass"
        : planId === "promax"
        ? "Pro Max"
        : "Premium Pro";

    const defaultPrice =
      planId === "daypass" ? "₹10" : planId === "promax" ? "₹209/mo" : "₹104/mo";

    const userName =
      user?.user_metadata?.full_name ||
      user?.user_metadata?.name ||
      fallbackName ||
      undefined;

    await sendAbandonedCheckoutEmail({
      userEmail: targetEmail,
      userName,
      planName,
      price: price || defaultPrice,
      billingCycle,
    });

    abandonedEmailCooldown.set(cooldownKey, now);
    logger.info(`[payment/abandoned] Sent recovery email to ${targetEmail} for plan ${planName}`);

    return NextResponse.json({
      success: true,
      message: "Abandoned checkout recovery email sent.",
    });
  } catch (error: any) {
    logger.error("[payment/abandoned] Error sending abandoned email:", error?.message);
    return NextResponse.json(
      { error: error?.message || "Failed to trigger recovery email." },
      { status: 500 }
    );
  }
}
