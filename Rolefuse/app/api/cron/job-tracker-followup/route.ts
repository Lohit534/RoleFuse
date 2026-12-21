import { NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { sendJobTrackerFollowUpEmail } from "@/lib/email";
import { logger } from "@/lib/logger";

const SYSTEM_TITLES = new Set(["SUPPORT_TICKET", "USER_FEEDBACK", "ADMIN_BROADCAST"]);
const sentResumeIds = new Set<string>();

/**
 * GET /api/cron/job-tracker-followup
 *
 * Checks for resume optimizations created ~48 hours ago (between 47 and 72 hours ago)
 * and sends a 48-hour Job Tracker follow-up email with a one-click template.
 */
export async function GET(req: Request) {
  try {
    const authHeader = req.headers.get("authorization");
    const cronSecret = process.env.CRON_SECRET;

    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = getAdminClient() as any;
    const now = Date.now();
    const fortySevenHoursAgo = new Date(now - 47 * 60 * 60 * 1000).toISOString();
    const seventyTwoHoursAgo = new Date(now - 72 * 60 * 60 * 1000).toISOString();

    const { data: recentOptimizations, error } = await admin
      .from("Resume")
      .select("id, userId, jobTitle, company, createdAt")
      .gte("createdAt", seventyTwoHoursAgo)
      .lte("createdAt", fortySevenHoursAgo);

    if (error) {
      logger.error("[cron/job-tracker-followup] DB query failed:", error.message);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!recentOptimizations || recentOptimizations.length === 0) {
      return NextResponse.json({
        success: true,
        message: "No 48-hour optimizations due for follow-up.",
        processedCount: 0,
        sentCount: 0,
      });
    }

    let sentCount = 0;
    const sentUserCompanyKeys = new Set<string>();

    for (const item of recentOptimizations) {
      if (!item?.id || sentResumeIds.has(item.id)) continue;
      if (item.jobTitle && SYSTEM_TITLES.has(item.jobTitle)) continue;

      const company = (item.company || "").trim();
      const jobTitle = (item.jobTitle || "").trim();
      if (!company || company === "General Application") continue;

      const { data: user } = await admin
        .from("User")
        .select("id, email, name")
        .eq("id", item.userId)
        .maybeSingle();

      if (!user?.email) continue;

      const dedupKey = `${user.email.toLowerCase()}::${company.toLowerCase()}`;
      if (sentUserCompanyKeys.has(dedupKey)) continue;

      try {
        await sendJobTrackerFollowUpEmail({
          userEmail: user.email,
          userName: user.name || undefined,
          company,
          jobTitle: jobTitle || "the open position",
        });
        sentResumeIds.add(item.id);
        sentUserCompanyKeys.add(dedupKey);
        sentCount++;
        logger.info(`[cron/job-tracker-followup] Sent follow-up to ${user.email} for ${company}`);
      } catch (sendErr: any) {
        logger.warn(`[cron/job-tracker-followup] Failed sending to ${user.email}:`, sendErr?.message);
      }
    }

    return NextResponse.json({
      success: true,
      processedCount: recentOptimizations.length,
      sentCount,
    });
  } catch (err: any) {
    logger.error("[cron/job-tracker-followup] Unhandled error:", err?.message);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
